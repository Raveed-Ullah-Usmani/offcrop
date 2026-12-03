(() => {
  'use strict';

  const threadPath = /^\/direct\/t\/[\w.-]+(?=\/|$)/;
  const rowSelector = '[aria-roledescription="message" i], [role="row"], [data-message-id]';
  const transcriptSelector = '[role="log"], [role="grid"], [data-testid="message-list"]';
  const editorSelector = '[contenteditable="true"], textarea';
  const temporaryMedia = /view once|allow replay|disappearing|vanish mode|view photo again/i;
  const excluded = 'nav, aside, [role="navigation"], dialog, [role="dialog"], [data-chat-media]';
  const nativeButton = 'button, [role="button"]';
  const initialHistoryPages = 3;
  const attachmentLabels = { photo: 'Photo', video: 'Video', reel: 'Reel', post: 'Post', story: 'Story', link: 'Link' };
  const mediaTabs = [
    ['uploads', 'Photos & videos', 'No photos or videos in the loaded messages.'],
    ['shared', 'Posts & Reels', 'No shared posts or Reels in the loaded messages.'],
    ['links', 'Links', 'No links in the loaded messages.'],
  ];
  let conversation;
  let currentMedia = [];
  let media = [];
  const observedMedia = new Map();
  let scheduled = false;
  let sidebar;
  let chatHistory;

  function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    if (tag === 'button') node.type = 'button';
    return node;
  }

  function displayed(element) {
    return element.checkVisibility({ checkVisibilityCSS: true }) && element.getClientRects().length > 0;
  }

  function eligible(element) {
    return !element.closest(excluded) && displayed(element);
  }

  function detailsHeading() {
    if (!location.pathname.startsWith('/direct/')) return null;
    const previous = sidebar?.heading;
    if (previous?.isConnected && displayed(previous)) {
      const { left, right } = previous.getBoundingClientRect();
      if (left >= innerWidth * 0.62 && left < innerWidth && right > innerWidth * 0.62) return previous;
    }
    const labels = document.querySelectorAll('h1, h2, h3, [role="heading"], span, div:not(:has(*))');
    for (const label of labels) {
      if (label.textContent.trim() !== 'Details' || label.closest('[data-chat-media]') || !displayed(label)) continue;
      const { left, top } = label.getBoundingClientRect();
      if (left < innerWidth * 0.62 || left >= innerWidth || top < 0 || top > Math.min(innerHeight / 3, 190)) continue;
      let heading = label;
      while (heading.parentElement && heading.parentElement.textContent.trim() === 'Details' && heading.parentElement !== document.body) {
        heading = heading.parentElement;
      }
      return heading;
    }
    return null;
  }

  function findConversation() {
    const route = location.pathname.match(threadPath)?.[0] ?? location.pathname;
    const editors = [...document.querySelectorAll(editorSelector)].reverse();
    for (const editor of editors) {
      if (!eligible(editor)) continue;
      const editorBounds = editor.getBoundingClientRect();
      const inColumn = (node) => {
        if (!eligible(node) || node.contains(editor)) return false;
        const bounds = node.getBoundingClientRect();
        const overlap = Math.min(bounds.right, editorBounds.right) - Math.max(bounds.left, editorBounds.left);
        return overlap >= Math.min(16, bounds.width / 2) && bounds.top < editorBounds.top;
      };
      for (let scope = editor.parentElement; scope && scope !== document.body; scope = scope.parentElement) {
        const list = [...scope.querySelectorAll(transcriptSelector)].filter(inColumn).findLast((element) =>
          element.matches('[role="log"]') || element.querySelector(rowSelector));
        const row = list?.querySelector(rowSelector) ?? [...scope.querySelectorAll(rowSelector)].find(inColumn);
        if (row || list) {
          const transcript = list ?? (row && scrollingParent(row, scope)) ?? scope;
          return { route, transcript };
        }
        const scroller = [...scope.querySelectorAll('div, section')].find((node) => {
          if (!node.querySelector('img, video, a[href]') || !inColumn(node)) return false;
          const rect = node.getBoundingClientRect();
          return rect.height >= 90 && rect.left <= editorBounds.left + 16 && rect.right >= editorBounds.right - 16
            && rect.bottom <= editorBounds.bottom + 20 && /auto|scroll/.test(getComputedStyle(node).overflowY);
        });
        if (scroller) return { route, transcript: scroller };
      }
    }
    const lists = [...document.querySelectorAll(transcriptSelector)].filter((node) => eligible(node)
      && (node.matches('[role="log"]') || node.querySelector(rowSelector)));
    return { route, transcript: lists.length === 1 ? lists[0] : null };
  }

  function signedMedia(raw) {
    const url = URL.parse(raw || '', location.href);
    if (!raw || !url || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return /(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname) ? url.href : null;
  }

  function labelOf(node) {
    return [node.getAttribute('aria-label'), node.getAttribute('title'), node.getAttribute('alt')].filter(Boolean).join(' ');
  }

  function usablePhoto(node) {
    const { width, height } = node.getBoundingClientRect();
    const action = node.closest(nativeButton);
    const label = labelOf(node);
    const attachment = /^(?:(?:open|view|shared) )?(?:photo|image)$/i.test(label.trim());
    const minimumSize = attachment ? 24 : 64;
    return width >= minimumSize && height >= minimumSize && displayed(node) && !/profile|avatar|sticker|emoji/i.test(label)
      && !node.closest('[data-view-once], [data-disappearing]')
      && !temporaryMedia.test(`${label} ${action ? labelOf(action) : ''}`);
  }

  function linkItem(href, poster) {
    if (typeof href !== 'string') return null;
    let url = URL.parse(href);
    if (['l.instagram.com', 'l.facebook.com'].includes(url?.hostname)) url = URL.parse(url.searchParams.get('u') ?? '');
    if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || signedMedia(url.href)) return null;
    const isInstagram = ['instagram.com', 'www.instagram.com'].includes(url.hostname);
    const type = isInstagram && url.pathname.match(/^\/(?:share\/|[\w.]+\/)?(p|reels?|tv|stories)\/[\w.-]+(?:\/[\w.-]+)?\/?$/)?.[1];
    if (isInstagram && !type) return null;
    const kind = type ? ({ p: 'post', reel: 'reel', reels: 'reel', tv: 'video', stories: 'story' })[type] : 'link';
    const key = kind === 'link' ? url.href : `${url.origin}${url.pathname.replace(/\/$/, '')}`;
    return { key: `${kind}:${key}`, kind, href: url.href, poster };
  }

  function messageRows(list) {
    const rows = [...list.querySelectorAll(rowSelector)];
    if (rows.length) return rows;
    const groups = [...list.querySelectorAll('[role="group"][tabindex="-1"], [role="article"], article')];
    if (groups.length) return groups.filter((group) => !groups.some((other) => other !== group && group.contains(other)));
    const bubbles = new Set();
    for (const item of list.querySelectorAll('img, video, a[href]')) {
      const control = item.closest(nativeButton) ?? item.closest('a[href]');
      const bubble = control && list.contains(control) ? control : item.parentElement === list ? item : item.parentElement;
      if (bubble !== list) bubbles.add(bubble);
    }
    return [...bubbles].filter((bubble) => ![...bubbles].some((other) => other !== bubble && other.contains(bubble)));
  }

  function collect(list) {
    if (!list || list.closest('[aria-busy="true"]')) return [];
    const found = new Map();
    for (const row of messageRows(list)) {
      if (temporaryMedia.test(labelOf(row)) || row.matches('[data-view-once], [data-disappearing]')) continue;
      const contents = (selector) => (row.matches(selector) ? [row] : [...row.querySelectorAll(selector)]).filter((node) => {
        const message = node.closest(rowSelector);
        return (!message || message === row) && !node.closest('[data-view-once], [data-disappearing]');
      });
      const images = contents('img');
      const photos = images.filter(usablePhoto)
        .map((image) => ({ image, url: signedMedia(image.currentSrc) || signedMedia(image.src) }))
        .filter(({ url }) => url);
      const cover = photos.find(({ image }) => !image.closest('a[href]') || linkItem(image.closest('a[href]').href));
      const anchors = contents('a[href]').filter(displayed);
      const links = anchors.map((anchor) => linkItem(anchor.href, photos.find(({ image }) => anchor.contains(image))?.url));
      let share = links.find((item) => item && item.kind !== 'link');
      if (share && !share.poster) share.poster = cover?.url;
      const videoButton = row.querySelector('img[src*="playButton.png" i]');
      const clip = row.querySelector('svg[aria-label="Clip" i], svg[aria-label="Reel" i]');
      const hasAuthor = anchors.some((anchor) => /^\/[\w.]+\/?$/.test(anchor.pathname)
        && ['instagram.com', 'www.instagram.com'].includes(anchor.hostname))
        && images.some((image) => image.width >= 20 && image.width <= 48 && image.height === image.width);
      const videos = contents('video');
      const nativeKind = clip ? 'reel' : hasAuthor ? 'post' : videoButton && !videos.length ? 'video' : null;
      if (!share && nativeKind && cover) {
        const control = cover.image.closest(nativeButton) ?? videoButton?.closest(nativeButton) ?? cover.image;
        share = { key: `${nativeKind}:${new URL(cover.url).pathname}`, kind: nativeKind, poster: cover.url, control };
      }
      for (const link of links) if (link?.kind === 'link') found.set(link.key, link);
      if (share) {
        found.set(share.key, share);
        continue;
      }
      const posters = new Set(videos.map((node) => signedMedia(node.poster)));
      const nodes = [...videos, ...photos.map(({ image }) => image)];
      for (const node of nodes) {
        const action = node.closest(`${nativeButton}, a`);
        if (!displayed(node) || temporaryMedia.test(`${labelOf(node)} ${action ? labelOf(action) : ''}`)) continue;
        const kind = node instanceof HTMLVideoElement ? 'video' : 'photo';
        const url = signedMedia(node.currentSrc) || signedMedia(node.src) || signedMedia(node.querySelector('source[src]')?.src);
        if (!url) continue;
        const poster = kind === 'video' ? signedMedia(node.poster) : null;
        if (kind === 'photo') {
          const anchor = node.closest('a[href]');
          if ((anchor && !signedMedia(anchor.href)) || posters.has(url)) continue;
        }
        const key = `${kind}:${new URL(url).pathname}`;
        found.set(key, { key, kind, url, poster });
      }
    }
    return [...found.values()].reverse();
  }

  function scrollingParent(node, boundary = document.body) {
    for (let element = node; element && element !== boundary; element = element.parentElement) {
      if (element.scrollHeight > element.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(element).overflowY)) return element;
    }
  }

  function clearPreview(preview) {
    preview.querySelector('video')?.pause();
    preview.replaceChildren();
    preview.hidden = true;
  }

  function itemsFor(category) {
    return media.filter((item) => {
      if (item.kind === 'link') return category === 'links';
      if (item.kind === 'photo' || (item.kind === 'video' && !item.href)) return category === 'uploads';
      return category === 'shared';
    });
  }

  function makeTile(item, index, open) {
    const reelLink = item.kind === 'reel' && item.href;
    const tile = make(reelLink ? 'a' : 'button', '', 'ig-chat-media-tile');
    if (reelLink) {
      tile.href = item.href;
      tile.target = '_blank';
      tile.rel = 'noopener noreferrer';
    } else if (item.kind === 'reel') {
      tile.addEventListener('click', () => item.control?.click());
    } else {
      tile.addEventListener('click', () => open(item));
    }
    const thumbnail = item.poster || (item.kind === 'photo' ? item.url : null);
    if (thumbnail && item.kind !== 'link') {
      const image = make('img');
      image.alt = '';
      image.loading = index < 6 ? 'eager' : 'lazy';
      image.decoding = 'async';
      if (item.kind === 'photo' && item.url !== thumbnail) {
        image.addEventListener('error', () => { if (image.isConnected) image.src = item.url; }, { once: true });
      }
      image.src = thumbnail;
      tile.append(image);
    }
    if (item.kind === 'link') {
      const url = new URL(item.href);
      tile.title = item.href;
      tile.append(make('strong', url.hostname), make('span', url.pathname, 'ig-chat-media-link-path'));
    } else if (item.kind !== 'photo') {
      tile.append(make('span', attachmentLabels[item.kind], 'ig-chat-media-badge'));
    }
    return tile;
  }

  function previewContent(item) {
    if (item.url) {
      const content = make(item.kind === 'video' ? 'video' : 'img');
      if (item.kind === 'video') {
        content.controls = true;
        content.playsInline = true;
        content.preload = 'metadata';
        if (item.poster) content.poster = item.poster;
      } else content.alt = 'Shared photo';
      content.src = item.url;
      content.addEventListener('error', () => {
        if (content.isConnected) content.replaceWith(make('p', 'Instagram could not load this item.'));
      });
      return content;
    }
    const content = make('div', '', 'ig-chat-media-linked');
    if (item.poster) {
      const image = make('img');
      image.alt = `${attachmentLabels[item.kind]} preview`;
      image.src = item.poster;
      content.append(image);
    }
    const label = attachmentLabels[item.kind].toLowerCase();
    if (item.href) {
      const link = make('a', `Open ${label}`);
      link.href = item.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (item.kind === 'link') content.append(make('p', new URL(item.href).hostname));
      content.append(link);
    } else if (item.control?.isConnected) {
      const open = make('button', `Open ${label} in chat`, 'ig-chat-media-preview-button');
      open.addEventListener('click', () => {
        const control = collect(conversation?.transcript).find((entry) => entry.key === item.key)?.control;
        if (control?.isConnected) control.click();
        else open.disabled = true;
      });
      content.append(open);
    }
    return content;
  }

  function buildSidebar() {
    const root = make('section', '', 'ig-chat-media-inline');
    root.dataset.chatMedia = '';
    root.setAttribute('aria-label', 'Shared media');
    const tablist = make('div', '', 'ig-chat-media-tabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Shared media categories');
    const content = make('div', '', 'ig-chat-media-inline-content');
    content.setAttribute('role', 'tabpanel');
    content.id = 'ig-chat-media-items';
    const tabs = new Map();
    for (const [key, label] of mediaTabs) {
      const tab = make('button', label);
      tab.id = `ig-chat-media-tab-${key}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', content.id);
      tab.addEventListener('click', () => {
        sidebar.category = key;
        sidebar.selected = null;
        renderSidebar();
        loadHistory();
      });
      tabs.set(key, tab);
      tablist.append(tab);
    }
    tablist.addEventListener('keydown', (event) => {
      const keys = [...tabs.keys()];
      const index = keys.indexOf(sidebar.category);
      const next = { ArrowLeft: (index + keys.length - 1) % keys.length, ArrowRight: (index + 1) % keys.length,
        Home: 0, End: keys.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      sidebar.category = keys[next];
      sidebar.selected = null;
      renderSidebar();
      tabs.get(sidebar.category).focus({ preventScroll: true });
      loadHistory();
    });
    content.addEventListener('scroll', () => {
      if (sidebar.selected || content.scrollHeight <= content.clientHeight) return;
      if (content.scrollHeight - content.scrollTop - content.clientHeight <= 20 && !chatHistory?.loading) {
        loadHistory(itemsFor(sidebar.category).length + 12);
      }
    }, { passive: true });
    const grid = make('div', '', 'ig-chat-media-grid');
    const message = make('p', '', 'ig-chat-media-message');
    message.setAttribute('role', 'status');
    const retry = make('button', 'Retry', 'ig-chat-media-preview-button ig-chat-media-retry');
    retry.addEventListener('click', () => {
      tabs.get(sidebar.category).focus({ preventScroll: true });
      loadHistory(undefined, true);
    });
    const back = make('button', '', 'ig-chat-media-back');
    back.setAttribute('aria-label', 'Back to gallery');
    const preview = make('div', '', 'ig-chat-media-preview');
    back.addEventListener('click', () => {
      sidebar.selected = null;
      renderSidebar();
      tabs.get(sidebar.category).focus({ preventScroll: true });
    });
    content.append(grid, message, retry, back, preview);
    root.append(tablist, content);
    return { root, content, tabs, category: 'uploads', grid, message, retry, back, preview, selected: null, previewItem: null };
  }

  function sameItem(a, b) {
    return Boolean(a && b && a.key === b.key && a.url === b.url && a.poster === b.poster
      && a.href === b.href && a.control === b.control);
  }

  function renderSidebar() {
    const { category, content, tabs, grid, message, retry, preview, back } = sidebar;
    const items = itemsFor(category);
    for (const [key, tab] of tabs) {
      tab.setAttribute('aria-selected', String(key === category));
      tab.tabIndex = key === category ? 0 : -1;
    }
    content.setAttribute('aria-labelledby', tabs.get(category).id);
    grid.dataset.category = category;
    const item = items.find((entry) => entry.key === sidebar.selected);
    back.hidden = !item;
    retry.hidden = Boolean(item) || !chatHistory?.unavailable;
    if (item) {
      grid.hidden = message.hidden = true;
      if (!sameItem(item, sidebar.previewItem)) {
        clearPreview(preview);
        preview.append(previewContent(item));
        preview.hidden = false;
        sidebar.previewItem = item;
      }
      return;
    }
    clearPreview(preview);
    sidebar.previewItem = null;
    grid.hidden = !items.length;
    const loading = Boolean(chatHistory?.loading);
    message.toggleAttribute('data-loading', loading);
    message.hidden = Boolean(items.length) && !loading && !chatHistory?.unavailable;
    if (loading) {
      message.setAttribute('aria-label', 'Loading older media');
      message.textContent = '';
    } else {
      message.removeAttribute('aria-label');
      if (chatHistory?.unavailable) message.textContent = 'Older media couldn’t be loaded.';
      else if (conversation?.transcript || chatHistory?.pageCount) message.textContent = mediaTabs.find(([key]) => key === category)[2];
      else message.textContent = 'Waiting for Instagram to load this conversation.';
    }
    if (items.length === sidebar.renderedItems?.length
      && items.every((entry, index) => sameItem(entry, sidebar.renderedItems[index]))) return;
    const previous = new Map(sidebar.renderedItems?.map((entry, index) =>
      [entry.key, { entry, tile: grid.children[index] }]));
    const open = (entry) => {
      sidebar.selected = entry.key;
      renderSidebar();
      back.focus({ preventScroll: true });
    };
    items.forEach((entry, index) => {
      const existing = previous.get(entry.key);
      const tile = sameItem(entry, existing?.entry) ? existing.tile : makeTile(entry, index, open);
      tile.setAttribute('aria-label', `Open ${entry.kind} ${index + 1}`);
      const atIndex = grid.children[index];
      if (tile !== atIndex) grid.insertBefore(tile, atIndex ?? null);
    });
    while (grid.children.length > items.length) grid.lastElementChild.remove();
    sidebar.renderedItems = items;
  }

  function attachSidebar(heading) {
    sidebar ??= buildSidebar();
    sidebar.heading = heading;
    const { root } = sidebar;
    let host = heading.closest('aside, [role="complementary"]');
    if (!host) {
      host = heading.parentElement;
      for (let ancestor = host.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
        const bounds = ancestor.getBoundingClientRect();
        if (bounds.left < innerWidth * 0.54 || bounds.right < innerWidth * 0.84) break;
        host = ancestor;
      }
    }
    const scroll = [...host.children].find((child) => child !== root && !child.contains(heading)
      && /auto|scroll/.test(getComputedStyle(child).overflowY) && /Members|Mute messages/i.test(child.textContent));
    if (scroll) host = scroll;
    const safety = [...host.children].find((child) => child !== root && !child.contains(heading)
      && !/Members|Mute messages/i.test(child.textContent)
      && [...child.querySelectorAll('button, [role="button"], span, div:not(:has(*))'), child].some(
        (label) => /^(Block|Report|Delete chat)$/i.test(label.textContent.trim())));
    const alreadyPlaced = root.parentElement === host && root.nextElementSibling === (safety ?? null);
    if (!alreadyPlaced) host.insertBefore(root, safety ?? null);
    return !alreadyPlaced;
  }

  function refreshGallery(force = false) {
    const entries = new Map(currentMedia.map((item) => [item.key, item]));
    for (const [key, item] of observedMedia) {
      if (!entries.has(key) && (item.kind !== 'reel' || item.href)) entries.set(key, item);
    }
    const sharesByPoster = new Map();
    for (const [key, item] of entries) {
      if (!item.href && item.poster && (item.kind === 'reel' || item.kind === 'post')) {
        sharesByPoster.set(`${item.kind}:${new URL(item.poster).pathname}`, key);
      }
    }
    for (const source of [chatHistory?.attachments, chatHistory?.cached]) {
      for (const [key, item] of source ?? []) {
        const localKey = item.href && item.poster && sharesByPoster.get(`${item.kind}:${new URL(item.poster).pathname}`);
        if (localKey && localKey !== key) entries.delete(localKey);
        const local = entries.get(key);
        if (!local || (source === chatHistory.attachments && !local.poster && item.poster)) entries.set(key, item);
      }
    }
    const updated = [...entries.values()];
    const changed = updated.length !== media.length || updated.some((item, index) => !sameItem(item, media[index]));
    media = updated;
    if (force || changed) renderSidebar();
  }

  function cacheItem(item) {
    const poster = signedMedia(item.poster);
    if (item.href) return linkItem(item.href, poster);
    const url = signedMedia(item.url);
    if (!url || !['photo', 'video'].includes(item.kind)) return null;
    return { key: `${item.kind}:${new URL(url).pathname}`, kind: item.kind, url, poster };
  }

  function saveCache(view) {
    clearTimeout(view.cacheTimer);
    view.cacheTimer = null;
    void instagramChatCache.save(view.cacheKey, [...view.discovered.values()], view.checkpoint);
  }

  function queueCacheSave(view) {
    if (view.cacheKey && view.cacheTimer == null) view.cacheTimer = setTimeout(() => saveCache(view), 150);
  }

  function rememberMedia(view, items) {
    if (!view?.cacheKey) return;
    let changed = false;
    for (const item of items) {
      const entry = cacheItem(item);
      if (!entry || sameItem(entry, view.discovered.get(entry.key))) continue;
      view.discovered.set(entry.key, { ...entry, observedAt: Date.now() });
      changed = true;
    }
    if (changed) queueCacheSave(view);
  }

  function clearHistory() {
    if (chatHistory) {
      chatHistory.controller.abort();
      if (chatHistory.cacheTimer != null) saveCache(chatHistory);
    }
    chatHistory = null;
  }

  function prepareHistory(route) {
    if (chatHistory?.route === route) return;
    clearHistory();
    const thread = /^\/direct\/t\/(\d+)$/.exec(route)?.[1];
    if (!thread) return;
    const controller = new AbortController();
    const view = {
      route, controller, nextPage: instagramChatHistory.pages(thread, controller.signal),
      more: true, pageCount: 0, attachments: new Map(), targets: new Map(),
      cacheKey: instagramChatCache.key(instagramChatHistory.accountID(), thread),
      cached: new Map(), discovered: new Map(),
    };
    chatHistory = view;
    view.cachedCheckpoint = instagramChatCache.load(view.cacheKey).then(({ items, checkpoint }) => {
      if (chatHistory !== view || location.pathname.match(threadPath)?.[0] !== route) return;
      for (const item of items) {
        const entry = cacheItem(item);
        if (entry) view.cached.set(entry.key, entry);
      }
      if (view.cached.size && sidebar?.root.isConnected) refreshGallery();
      return checkpoint;
    });
    return true;
  }

  async function loadHistory(target = 12, retry = false) {
    const view = chatHistory;
    if (!view?.more || (view.unavailable && !retry)) return;
    const sameConversation = () => chatHistory === view && location.pathname.match(threadPath)?.[0] === view.route;
    const galleryOpen = () => sidebar?.root.isConnected;
    if (galleryOpen()) {
      const category = sidebar.category;
      view.targets.set(category, Math.max(view.targets.get(category) ?? 0, target));
    }
    if (view.loading) return;
    const needsPage = () => {
      if (!galleryOpen()) return view.pageCount < initialHistoryPages && !document.hidden;
      return view.pageCount === 0 || itemsFor(sidebar.category).length < (view.targets.get(sidebar.category) ?? 12)
        || (!sidebar.selected && sidebar.content.scrollHeight <= sidebar.content.clientHeight + 1);
    };
    if (!sameConversation() || (!retry && !needsPage())) return;
    view.unavailable = false;
    view.loading = true;
    if (galleryOpen()) renderSidebar();
    try {
      while (sameConversation() && view.more && (retry || needsPage())) {
        retry = false;
        const { items, more, checkpoint } = await view.nextPage(view.pageCount === 0 ? view.cachedCheckpoint : null);
        if (!sameConversation()) return;
        view.more = more;
        view.pageCount++;
        const updates = [];
        for (const message of items) {
          for (const item of instagramChatHistory.fromMessage(message, signedMedia, linkItem)) {
            if (sameItem(item, view.attachments.get(item.key))) continue;
            view.attachments.set(item.key, item);
            updates.push(item);
          }
        }
        if (updates.length) {
          rememberMedia(view, updates);
          if (galleryOpen()) refreshGallery();
        }
        if (checkpoint || view.checkpoint) {
          view.checkpoint = checkpoint;
          queueCacheSave(view);
        }
      }
    } catch {
      if (!sameConversation()) return;
      view.unavailable = true;
    } finally {
      if (sameConversation()) {
        view.loading = false;
        if (galleryOpen()) renderSidebar();
      }
    }
  }

  function scan() {
    scheduled = false;
    const prepared = prepareHistory(location.pathname.match(threadPath)?.[0]);
    const heading = detailsHeading();
    if (!heading) {
      if (sidebar) {
        clearPreview(sidebar.preview);
        sidebar.root.remove();
        sidebar = null;
      }
      conversation = null;
      currentMedia = [];
      media = [];
      observedMedia.clear();
      if (prepared) loadHistory();
      return;
    }
    const next = findConversation();
    const changedConversation = !conversation || conversation.route !== next.route
      || (!threadPath.test(next.route) && conversation.transcript !== next.transcript);
    const changedTranscript = next.transcript !== conversation?.transcript;
    conversation = next;
    const attached = attachSidebar(heading);
    if (changedConversation) {
      observedMedia.clear();
      sidebar.category = 'uploads';
      sidebar.selected = null;
    }
    currentMedia = collect(conversation.transcript);
    for (const { control, ...item } of currentMedia) observedMedia.set(item.key, item);
    rememberMedia(chatHistory, currentMedia);
    refreshGallery(attached || changedConversation || changedTranscript);
    if (changedConversation) loadHistory();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(scan);
  }

  new MutationObserver((records) => {
    if (records.some(({ target }) => !(target instanceof Element ? target : target.parentElement)?.closest('[data-chat-media]'))) schedule();
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ['src', 'srcset', 'poster', 'href', 'aria-busy', 'aria-hidden', 'aria-label', 'hidden', 'open'] });
  document.addEventListener('load', (event) => {
    if (sidebar?.root.isConnected && event.target instanceof HTMLImageElement
      && !event.target.closest('[data-chat-media]')) schedule();
  }, true);
  addEventListener('popstate', schedule);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !sidebar?.root.isConnected) loadHistory();
  });
  addEventListener('pagehide', clearHistory);
  addEventListener('pageshow', () => {
    if (!chatHistory) conversation = null;
    schedule();
  });
  addEventListener('resize', schedule);
  addEventListener('scroll', (event) => {
    const list = conversation?.transcript;
    const scroller = scrollingParent(list);
    if (scroller && event.target === scroller) schedule();
  }, { capture: true, passive: true });
  scan();
})();
