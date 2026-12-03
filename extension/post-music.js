(() => {
  'use strict';

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const postPath = /^\/(?:[\w.]+\/)?p\/([\w-]{1,14})\/?$/;
  const cardSelector = ':is(article, [role="article"]):not([aria-roledescription="message" i])';
  const playerSelector = '[data-instagram-post-music]';
  const speakerSize = 32;
  const speakerInset = 12;
  const creditLineHeight = 15;
  const cards = new Map();
  const requests = new Map();
  let blockedUntil = 0;
  let active = null;
  let scheduled = false;
  let autoplayScheduled = false;
  let placementScheduled = false;
  let focusedPost = null;
  let autoplayState = 'new';
  const playerSizes = new ResizeObserver(() => scheduleScan());

  function postCode(href) {
    const url = URL.parse(href, location.origin);
    if (url && ['https://instagram.com', 'https://www.instagram.com'].includes(url.origin)) {
      return url.pathname.match(postPath)?.[1];
    }
  }

  function mediaId(code) {
    let id = 0n;
    for (const char of code) id = id * 64n + BigInt(alphabet.indexOf(char));
    return id.toString();
  }

  function streamURL(...candidates) {
    for (const candidate of candidates) {
      if (typeof candidate !== 'string') continue;
      try {
        const url = new URL(candidate);
        if (url.protocol === 'https:' && !url.username && !url.password && !url.port
          && /(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname)) return url.href;
      } catch {
        // Some Instagram responses provide an empty or expired alternative URL.
      }
    }
  }

  function numberOrZero(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  }

  function readTrack(post) {
    if (![1, 8].includes(post.media_type) || post.carousel_media?.some((slide) => slide.media_type === 2)) return null;
    const attachment = post.music_metadata;
    const info = attachment?.music_info;
    const original = attachment?.original_sound_info;
    const asset = info?.music_asset_info ?? original;
    const clip = info?.music_consumption_info ?? original?.music_consumption_info ?? original;
    const url = streamURL(asset?.progressive_download_url, asset?.fast_start_progressive_download_url);
    if (!url || clip?.should_mute_audio || original?.is_audio_muted) return null;
    return {
      url,
      title: asset.title || asset.original_audio_title || 'Post music',
      artist: asset.display_artist || asset.artist_name || asset.ig_artist?.username || '',
      start: numberOrZero(clip?.audio_asset_start_time_in_ms ?? clip?.audio_start_time_in_ms) / 1000,
      length: numberOrZero(clip?.overlap_duration_in_ms) / 1000,
    };
  }

  async function getTrack(code) {
    if (Date.now() < blockedUntil) return undefined;
    const id = mediaId(code);
    const response = await fetch(`/api/v1/media/${id}/info/`, {
      credentials: 'same-origin',
      headers: { 'X-IG-App-ID': '936619743392459', 'X-Requested-With': 'XMLHttpRequest' },
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 429 || response.status === 401 || response.status === 403) {
      const seconds = Number(response.headers.get('Retry-After')) || 60;
      blockedUntil = Date.now() + Math.max(seconds, 15) * 1000;
      return undefined;
    }
    if (response.status === 404) return null;
    if (!response.ok) return undefined;
    const data = await response.json();
    const post = data.items?.find((item) => (item.code ?? item.shortcode) === code
      || String(item.pk ?? item.id).split('_')[0] === id);
    return post ? readTrack(post) : null;
  }

  function trackFor(code) {
    const cached = requests.get(code);
    if (cached && cached.until > Date.now()) return cached.promise;
    const entry = { until: Infinity };
    entry.promise = getTrack(code).catch(() => undefined).then((track) => {
      entry.until = Date.now() + (track === undefined ? 15000 : 5 * 60000);
      return track;
    });
    if (requests.size > 128) requests.delete(requests.keys().next().value);
    requests.set(code, entry);
    return entry.promise;
  }

  function stop(player = active) {
    if (!player || player !== active) return;
    active = null;
    clearTimeout(player.timer);
    player.audio.pause();
    player.audio.removeAttribute('src');
    player.audio.load();
    player.audio.remove();
    setPlaying(player.info.button, false);
  }

  function setPlaying(button, playing) {
    button.dataset.playing = String(playing);
    button.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
  }

  function play(player) {
    const { info } = player;
    setPlaying(info.button, true);
    player.audio.play().catch((error) => {
      if (active !== player || error.name === 'AbortError') return;
      stop(player);
      if (error.name === 'NotAllowedError') {
        if (player.automatic && focusedPost === info) autoplayState = 'blocked';
        else info.status.textContent = 'Playback blocked by browser';
        return;
      }
      info.status.textContent = 'Music unavailable';
    });
  }

  function start(info, automatic = false) {
    stop();
    const { row, status, track } = info;
    const audio = new Audio();
    audio.hidden = true;
    audio.preload = 'none';
    row.append(audio);
    const player = { audio, info, automatic, timer: undefined };
    active = player;
    status.textContent = '';
    audio.src = track.url;
    const end = track.length ? track.start + track.length : Infinity;

    function checkEnd() {
      if (active !== player) return;
      clearTimeout(player.timer);
      if (audio.currentTime >= end) finish();
      else if (!audio.paused && !audio.seeking && Number.isFinite(end)) {
        player.timer = setTimeout(checkEnd, Math.max(30, (end - audio.currentTime) * 1000));
      }
    }

    function finish() {
      stop(player);
      scheduleAutoplay();
    }

    function playbackError() {
      if (active !== player) return;
      stop(player);
      status.textContent = 'Music unavailable';
    }

    audio.addEventListener('loadedmetadata', () => {
      if (active === player && track.start >= audio.duration) playbackError();
    });
    for (const event of ['playing', 'timeupdate', 'seeked']) audio.addEventListener(event, checkEnd);
    audio.addEventListener('ended', finish);
    audio.addEventListener('error', playbackError);
    // Set the initial seek before play() so the first audible sample is at the clip offset.
    audio.currentTime = track.start;
    play(player);
  }

  function mostVisiblePost() {
    if (document.hidden) return null;
    let best = null;
    let bestDistance = Infinity;
    const middle = innerHeight / 2;
    for (const [card, info] of cards) {
      if (!info.visible || !card.isConnected) continue;
      const { top, bottom, height } = card.getBoundingClientRect();
      const visibleTop = Math.max(0, top);
      const visibleBottom = Math.min(innerHeight, bottom);
      if (visibleBottom - visibleTop < Math.min(height / 2, innerHeight / 3)) continue;
      const distance = Math.abs((visibleTop + visibleBottom) / 2 - middle);
      if (distance < bestDistance) {
        best = info;
        bestDistance = distance;
      }
    }
    return best;
  }

  function syncAutoplay(fromGesture = false) {
    const post = mostVisiblePost();
    if (post !== focusedPost) {
      focusedPost = post;
      autoplayState = 'new';
      if (active && active.info !== post && (active.automatic || active.audio.paused)) stop();
    }
    if (active) {
      if (active.info === post) autoplayState = 'done';
      return;
    }
    if (!post?.row?.isConnected || !(autoplayState === 'new' || (fromGesture && autoplayState === 'blocked'))) return;
    autoplayState = 'done';
    start(post, true);
  }

  function scheduleAutoplay() {
    if (autoplayScheduled) return;
    autoplayScheduled = true;
    requestAnimationFrame(() => {
      autoplayScheduled = false;
      syncAutoplay();
    });
  }

  function mount(card, info, track) {
    const row = document.createElement('div');
    row.dataset.instagramPostMusic = '';
    const button = document.createElement('button');
    button.type = 'button';
    setPlaying(button, false);
    const icon = document.createElement('span');
    icon.className = 'post-music-icon';
    icon.setAttribute('aria-hidden', 'true');
    const waves = document.createElement('span');
    waves.className = 'post-music-waves';
    icon.append(waves);
    const credit = document.createElement('div');
    credit.className = 'post-music-credit';
    const byline = document.createElement('div');
    byline.className = 'post-music-byline';
    const trackLabel = document.createElement('span');
    trackLabel.className = 'post-music-track';
    const note = document.createElement('span');
    note.className = 'post-music-note';
    note.setAttribute('aria-hidden', 'true');
    note.textContent = '♪';
    const title = document.createElement('span');
    title.className = 'post-music-title';
    title.textContent = [track.artist, track.title].filter(Boolean).join(' · ');
    button.title = title.textContent;
    button.append(icon);
    trackLabel.append(note, title);
    byline.append(trackLabel);
    credit.append(byline);
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (focusedPost === info) autoplayState = 'done';
      if (active?.info !== info) {
        start(info);
      } else if (active.audio.paused) {
        active.automatic = false;
        play(active);
      } else {
        clearTimeout(active.timer);
        active.audio.pause();
        setPlaying(button, false);
      }
    });
    row.append(credit, button, status);
    Object.assign(info, { row, button, status, byline, trackLabel });
    playerSizes.observe(card);
    placePlayer(card, info);
    scheduleAutoplay();
  }

  function photoBounds(card) {
    const cardBounds = card.getBoundingClientRect();
    let best;
    let area = 0;
    for (const image of card.querySelectorAll('img')) {
      const bounds = image.getBoundingClientRect();
      if (bounds.width < 180 || bounds.height < 120) continue;
      let left = Math.max(cardBounds.left, bounds.left);
      let right = Math.min(cardBounds.right, bounds.right);
      let top = Math.max(cardBounds.top, bounds.top);
      let bottom = Math.min(cardBounds.bottom, bounds.bottom);
      for (let parent = image.parentElement; parent && parent !== card; parent = parent.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(parent);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        const clip = parent.getBoundingClientRect();
        if (overflowX !== 'visible') {
          left = Math.max(left, clip.left);
          right = Math.min(right, clip.right);
        }
        if (overflowY !== 'visible') {
          top = Math.max(top, clip.top);
          bottom = Math.min(bottom, clip.bottom);
        }
      }
      const width = right - left;
      const height = bottom - top;
      if (width < bounds.width / 2 || height <= 0 || !image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (width * height > area) {
        area = width * height;
        best = { left, right, top, bottom, width };
      }
    }
    return best;
  }

  function viewportForPlayer() {
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const left = viewport?.offsetLeft ?? 0;
    const right = Math.min(innerWidth, left + (viewport?.width ?? innerWidth));
    let bottom = Math.min(innerHeight, top + (viewport?.height ?? innerHeight));
    const viewportBottom = bottom;
    const candidates = document.querySelectorAll('nav, [role="navigation"], footer, a[href="/direct/inbox/"], [aria-label="Messages" i]');
    const visited = new Set();
    for (const candidate of candidates) {
      for (let rail = candidate; rail && rail !== document.body && !visited.has(rail); rail = rail.parentElement) {
        visited.add(rail);
        const bounds = rail.getBoundingClientRect();
        if (bounds.width < innerWidth / 2 || bounds.height < 24 || bounds.height > innerHeight / 3
          || bounds.top < innerHeight / 2 || bounds.bottom < viewportBottom - 24) continue;
        if (['fixed', 'sticky'].includes(getComputedStyle(rail).position)) bottom = Math.min(bottom, bounds.top);
      }
    }
    return { top, right, bottom, left };
  }

  function speakerFits(card, row, right, bottom, viewport) {
    const left = right - speakerSize;
    const top = bottom - speakerSize;
    // Leave more clearance when showing the button again so it stays steady near the edge.
    const gap = row.hasAttribute('data-hide-speaker') ? 6 : 2;
    if (left < viewport.left + gap || right > viewport.right - gap
      || top < viewport.top + gap || bottom > viewport.bottom - gap) return false;
    const centerX = right - speakerSize / 2;
    const centerY = bottom - speakerSize / 2;
    const reach = speakerSize / 2 - 2;
    return [[centerX, centerY], [centerX - reach, centerY], [centerX + reach, centerY],
      [centerX, centerY - reach], [centerX, centerY + reach]].every(([x, y]) => {
      const surface = document.elementsFromPoint(x, y).find((element) => !element.closest(playerSelector));
      return Boolean(surface && card.contains(surface));
    });
  }

  function postAuthor(card, header, photo) {
    for (const link of (header ?? card).querySelectorAll('a[href]')) {
      const name = link.pathname.match(/^\/([\w.]+)\/?$/)?.[1];
      if (link.origin !== location.origin || !name || link.textContent.trim().replace(/^@/, '') !== name) continue;
      const bounds = link.getBoundingClientRect();
      if (bounds.width && bounds.height && bounds.right > photo.left && bounds.left < photo.right
        && bounds.top <= photo.top + 42 && bounds.bottom >= photo.top - 88) return bounds;
    }
    return null;
  }

  function bylineFrame(element, allowPlainText = false) {
    const text = element.textContent.replace(/[\u200B-\u200F\u2060\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 160) return null;
    const locationSelector = 'a[href^="/explore/locations/"], a[href^="https://www.instagram.com/explore/locations/"]';
    const location = element.matches(locationSelector) ? element : element.querySelector(locationSelector);
    if (location && location.origin === window.location.origin) return { text, href: location.href };
    if (/^Suggested(?: for you)?$/i.test(text) || (allowPlainText && !element.querySelector('a, button, [role="button"]'))) {
      return { text };
    }
    return null;
  }

  function postByline(card, author) {
    const inByline = (bounds) => bounds.width > 0 && bounds.height > 0 && Math.abs(bounds.left - author.left) < 18
      && bounds.top >= author.bottom - 9 && bounds.top < author.bottom + 23;

    // Instagram measures the attributions offscreen, then renders just the current one in the next element.
    for (const measure of card.querySelectorAll('div[style*="visibility"]')) {
      const { visibility, position, height, overflow, pointerEvents } = measure.style;
      if (visibility !== 'hidden' || pointerEvents !== 'none'
        || !(position === 'absolute' || (height === '0px' && overflow === 'hidden'))) continue;
      const element = measure.nextElementSibling;
      if (!element) continue;
      const bounds = element.getBoundingClientRect();
      if (!inByline(bounds)) continue;
      const frames = [...measure.children].map((child) => bylineFrame(child, true));
      if (frames.length === 2 && frames.every(Boolean)) return { element, frames, bounds };
      return { bounds };
    }

    for (const element of card.querySelectorAll('a[href*="/explore/locations/"], span, div, p')) {
      if (element.closest(playerSelector)) continue;
      const frame = bylineFrame(element);
      if (!frame || [...element.children].some((child) => bylineFrame(child)?.text === frame.text)
        || (!element.hasAttribute('data-offcrop-hide-native-byline') && getComputedStyle(element).visibility === 'hidden')) continue;
      const bounds = element.getBoundingClientRect();
      if (inByline(bounds)) return { element, frames: [frame], bounds };
    }
    return null;
  }

  function cyclePostByline(info, native) {
    if (!info.row) return;
    const element = native?.element ?? null;
    const frames = native?.frames ?? [];
    const signature = JSON.stringify(frames);
    if (info.nativeByline === element && info.bylineSignature === signature) return;
    info.nativeByline?.removeAttribute('data-offcrop-hide-native-byline');
    info.nativeByline = element;
    info.bylineSignature = signature;

    const makeFrame = ({ text, href }, repeated = false) => {
      const frame = document.createElement(href && !repeated ? 'a' : 'span');
      frame.className = 'post-music-native-line';
      frame.textContent = text;
      if (repeated) frame.setAttribute('aria-hidden', 'true');
      if (href && !repeated) frame.href = href;
      return frame;
    };
    if (element) {
      info.byline.replaceChildren(...frames.map((frame) => makeFrame(frame)), info.trackLabel, makeFrame(frames[0], true));
      const linkIndex = frames.findIndex((frame) => frame.href);
      info.byline.style.setProperty('--offcrop-link-offset', `${-Math.max(0, linkIndex) * creditLineHeight}px`);
      info.row.setAttribute('data-offcrop-cycle-credit', String(frames.length + 1));
      element.setAttribute('data-offcrop-hide-native-byline', '');
    } else {
      info.byline.replaceChildren(info.trackLabel);
      info.row.removeAttribute('data-offcrop-cycle-credit');
    }
  }

  function placePlayer(card, info, viewport = viewportForPlayer()) {
    const { row } = info;
    const photo = photoBounds(card);
    const header = card.querySelector('header');
    row.toggleAttribute('data-over-photo', !!photo);
    if (!photo) {
      cyclePostByline(info, null);
      row.removeAttribute('data-hide-speaker');
      row.removeAttribute('data-author-credit');
      row.removeAttribute('data-credit-on-photo');
      if (header && row.previousElementSibling !== header) header.after(row);
      else if (!header && row.parentElement !== card) card.prepend(row);
      return;
    }
    if (row.parentElement !== card || row !== card.firstElementChild) card.prepend(row);
    // The zero-size anchor avoids changing how Instagram positions its own controls.
    const anchor = row.getBoundingClientRect();
    const author = postAuthor(card, header, photo);
    const native = author && info.visible ? postByline(card, author) : null;
    const nativeBounds = native?.bounds;
    cyclePostByline(info, native);
    const headerBounds = header?.getBoundingClientRect();
    const headerOverlapsPhoto = headerBounds && headerBounds.left < photo.right && headerBounds.right > photo.left
      && headerBounds.top <= photo.top + 24 && headerBounds.bottom > photo.top;
    const creditTop = native?.element ? nativeBounds.top + (nativeBounds.height - creditLineHeight) / 2
      : nativeBounds ? Math.max(photo.top + 9, nativeBounds.bottom + 3)
      : author ? author.bottom + 2
      : headerOverlapsPhoto ? Math.max(photo.top + 9, headerBounds.bottom + 3) : photo.top + 9;
    const creditLeft = nativeBounds?.left ?? author?.left ?? photo.left + 10;
    let creditRight = photo.right - 50;
    if (author && header) {
      for (const control of header.querySelectorAll('button, [role="button"]')) {
        const bounds = control.getBoundingClientRect();
        if (bounds.width && bounds.left > author.left && bounds.top < creditTop + 15 && bounds.bottom > creditTop) {
          creditRight = Math.min(creditRight, bounds.left - 8);
        }
      }
    }
    const creditWidth = Math.min(author ? 310 : 270, creditRight - creditLeft);
    const right = photo.right - speakerInset;
    const bottom = photo.bottom - speakerInset;
    row.toggleAttribute('data-hide-speaker', !speakerFits(card, row, right, bottom, viewport));
    row.toggleAttribute('data-author-credit', Boolean(author));
    row.toggleAttribute('data-credit-on-photo', creditTop + 15 > photo.top);
    row.style.setProperty('--music-left', `${creditLeft - anchor.left}px`);
    row.style.setProperty('--music-top', `${creditTop - anchor.top}px`);
    row.style.setProperty('--music-line-height', `${creditLineHeight}px`);
    row.style.setProperty('--music-right', `${right - anchor.left}px`);
    row.style.setProperty('--music-bottom', `${bottom - anchor.top}px`);
    row.style.setProperty('--music-width', `${Math.max(0, creditWidth)}px`);
  }

  function schedulePlacement() {
    if (placementScheduled) return;
    placementScheduled = true;
    requestAnimationFrame(() => {
      placementScheduled = false;
      let viewport;
      for (const [card, info] of cards) {
        if (info.visible && info.row) placePlayer(card, info, viewport ??= viewportForPlayer());
      }
    });
  }

  async function loadPlayer(card, info) {
    if (info.loading || info.track !== undefined || Date.now() < info.retryAt) return;
    info.loading = true;
    const track = await trackFor(info.code);
    info.loading = false;
    if (!card.isConnected || cards.get(card) !== info) return;
    info.track = track;
    if (track) mount(card, info, track);
    if (track === undefined) info.retryAt = Date.now() + 15000;
  }

  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const info = cards.get(entry.target);
      if (!info) continue;
      info.visible = entry.isIntersecting;
      if (info.visible) loadPlayer(entry.target, info);
      else {
        cyclePostByline(info, null);
        if (active?.info === info) stop();
      }
    }
    schedulePlacement();
    scheduleAutoplay();
  });

  function linkedCode(card) {
    for (const time of card.querySelectorAll('a[href] time')) {
      const code = postCode(time.closest('a').href);
      if (code) return code;
    }
    for (const link of card.querySelectorAll('a[href*="/p/"]')) {
      const code = postCode(link.href);
      if (code) return code;
    }
  }

  function scan() {
    const post = postCode(location.href);
    const inMessages = /^\/direct(?:\/|$)/.test(location.pathname);
    const found = new Map();
    const dialog = [...document.querySelectorAll(':is([role="dialog"], dialog[open]):not([data-chat-media])')]
      .findLast((element) => element.getClientRects().length && (element.querySelector(cardSelector)
        || (post && !element.querySelector('[aria-roledescription="message" i]')
          && [...element.querySelectorAll('img')].some((image) => image.clientWidth >= 160 && image.clientHeight >= 120))));
    const root = dialog ?? document;
    const articles = inMessages ? [] : [...root.querySelectorAll(cardSelector)];
    for (const article of articles) {
      const code = (articles.length === 1 ? post : undefined) ?? linkedCode(article);
      if (code) found.set(article, code);
    }
    if (post && !found.size) {
      const main = dialog ?? document.querySelector('main, [role="main"]');
      if (main?.querySelector('img')) found.set(main, post);
    }

    for (const [card, info] of cards) {
      if (found.get(card) !== info.code) {
        if (active?.info === info) stop();
        visibility.unobserve(card);
        playerSizes.unobserve(card);
        cyclePostByline(info, null);
        info.row?.remove();
        cards.delete(card);
      }
    }
    for (const [card, code] of found) {
      const info = cards.get(card);
      if (!info) {
        cards.set(card, { code, track: undefined, retryAt: 0, visible: false });
        visibility.observe(card);
      } else if (info.row && (info.visible || !card.contains(info.row))) {
        schedulePlacement();
      } else if (info.visible) {
        loadPlayer(card, info);
      }
    }
    scheduleAutoplay();
  }

  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      scan();
    });
  }

  new MutationObserver((records) => {
    if (records.some(({ target }) => !(target instanceof Element ? target : target.parentElement)?.closest(playerSelector))) scheduleScan();
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href'] });
  addEventListener('popstate', scheduleScan);
  addEventListener('resize', scheduleScan);
  addEventListener('scroll', scheduleAutoplay, { capture: true, passive: true });
  addEventListener('scroll', schedulePlacement, { capture: true, passive: true });
  window.visualViewport?.addEventListener('resize', schedulePlacement);
  window.visualViewport?.addEventListener('scroll', schedulePlacement);
  document.addEventListener('visibilitychange', () => syncAutoplay());
  document.addEventListener('click', (event) => {
    if (event.isTrusted && !event.target.closest?.(playerSelector)) syncAutoplay(true);
  }, true);
  document.addEventListener('load', (event) => {
    if (event.target instanceof HTMLImageElement) scheduleScan();
  }, true);
  addEventListener('pagehide', () => {
    stop();
    focusedPost = null;
  });
  addEventListener('pageshow', scheduleAutoplay);
  scan();
})();
