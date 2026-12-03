const instagramChatHistory = (() => {
  'use strict';

  // Persisted Instagram Web queries tracked by mautrix-meta in pkg/messagix/graphql/docs.go.
  const queries = {
    IGDThreadDetailQuery: '37117700834487428',
    IGDMessageListOffMsysQuery: '27502152406082940',
  };
  const fallbackPageSize = 20;
  const historyPageSize = 50;
  const relayPageCount = '__relay_internal__pv__IGDInitialMessagePageCountrelayprovider';
  const unavailable = () => new Error('Instagram Web did not provide chat history.');
  const array = (value) => Array.isArray(value) ? value : [];

  function threadID(value) {
    if (Number.isSafeInteger(value)) value = String(value);
    return typeof value === 'string' && /^\d{1,40}$/.test(value) ? value : null;
  }

  function matchesThread(wrapper, id) {
    const thread = wrapper?.as_ig_direct_thread;
    return thread && [thread.thread_key, thread.thread_fbid, thread.thread_id, thread.id, wrapper.id]
      .map(threadID).includes(id);
  }

  function preloadedThread(id) {
    for (const script of document.querySelectorAll('script[type="application/json"][data-sjs]')) {
      const source = script.textContent;
      if (!source.includes('RelayPrefetchedStreamCache') || !source.includes('"get_slide_thread_nullable"')) continue;
      let pending;
      try {
        pending = [JSON.parse(source)];
      } catch {
        continue;
      }
      while (pending.length) {
        const entry = pending.pop();
        if (Array.isArray(entry) && entry[0] === 'RelayPrefetchedStreamCache' && entry[1] === 'next') {
          for (const argument of array(entry[3])) {
            const wrapper = argument?.__bbox?.result?.data?.get_slide_thread_nullable;
            const connection = wrapper?.as_ig_direct_thread?.slide_messages;
            if (matchesThread(wrapper, id) && Array.isArray(connection?.edges)
              && typeof connection.page_info?.has_next_page === 'boolean') return wrapper;
          }
          continue;
        }
        for (const child of Object.values(entry ?? {})) {
          if (child && typeof child === 'object') pending.push(child);
        }
      }
    }
    return null;
  }

  function fetchFromInstagram(path, signal, options = {}) {
    return fetch(new URL(path, location.origin), {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      ...options,
    });
  }

  function pageConfig(source) {
    return {
      dtsg: source.match(/"DTSGInitialData"\s*,\s*\[\s*\]\s*,\s*\{[^{}]*?"token"\s*:\s*"([^"\\]+)"/)?.[1],
      lsd: source.match(/"LSD"\s*,\s*\[\s*\]\s*,\s*\{[^{}]*?"token"\s*:\s*"([^"\\]+)"/)?.[1],
      haste: source.match(/"haste_session"\s*:\s*"([^"\\]+)"/)?.[1],
      revision: source.match(/"__spin_r"\s*:\s*(\d+)/)?.[1],
      spinBranch: source.match(/"__spin_b"\s*:\s*"([^"\\]+)"/)?.[1],
      spinTime: source.match(/"__spin_t"\s*:\s*(\d+)/)?.[1],
      viewer: source.match(/"InstagramWebFBID"\s*,\s*\[\s*\]\s*,\s*\{\s*"instagram_web_fbid"\s*:\s*"(\d+)"/)?.[1],
    };
  }

  async function sessionConfig(signal) {
    const scripts = [...document.querySelectorAll('script:not([src])')].map((script) => script.textContent);
    let config = pageConfig(scripts.join('\n'));
    if (!config.dtsg || !config.lsd) {
      const response = await fetchFromInstagram('/direct/inbox/', signal);
      if (!response.ok) throw unavailable();
      config = pageConfig(await response.text());
    }
    if (!config.dtsg || !config.lsd) throw unavailable();
    return config;
  }

  function cookie(name) {
    return document.cookie.split(/;\s*/).find((entry) => entry.startsWith(name + '='))?.slice(name.length + 1) ?? '';
  }

  function viewerFromCookie() {
    try {
      return threadID(decodeURIComponent(cookie('rur')).split(',')[1]);
    } catch {
      return null;
    }
  }

  function accountID() {
    return [threadID(cookie('ds_user_id')), viewerFromCookie()].find((id) => id && id !== '0')
      ?? pageConfig([...document.querySelectorAll('script:not([src])')].map((script) => script.textContent).join('\n')).viewer;
  }

  function reader(config, signal) {
    const { dtsg, lsd, haste, revision, spinBranch, spinTime, viewer } = config;
    const checksum = [...dtsg].reduce((sum, character) => sum + character.charCodeAt(0), 0);
    const base = {
      av: viewer ?? viewerFromCookie() ?? threadID(cookie('ds_user_id')) ?? '0',
      __d: 'www',
      __user: '0',
      __a: '1',
      dpr: String(devicePixelRatio),
      __ccg: 'MODERATE',
      __comet_req: '7',
      __spin_b: spinBranch ?? 'trunk',
      fb_dtsg: dtsg,
      lsd,
      jazoest: '2' + checksum,
      server_timestamps: 'true',
      fb_api_caller_class: 'RelayModern',
    };
    if (haste) base.__hs = haste;
    if (revision) base.__rev = base.__spin_r = revision;
    if (spinTime) base.__spin_t = spinTime;
    let requestNumber = 0;

    return async (name, variables) => {
      const headers = {
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '359341',
        'X-FB-LSD': lsd,
        'X-FB-Friendly-Name': name,
        'X-IG-Max-Touch-Points': String(navigator.maxTouchPoints),
        'X-Requested-With': 'XMLHttpRequest',
      };
      const csrf = cookie('csrftoken');
      if (csrf) headers['X-CSRFToken'] = csrf;
      const body = new URLSearchParams({
        ...base,
        __req: (++requestNumber).toString(36),
        fb_api_req_friendly_name: name,
        doc_id: queries[name],
        variables: JSON.stringify(variables),
      });
      const response = await fetchFromInstagram('/api/graphql', signal, { method: 'POST', headers, body });
      if (!response.ok) throw Object.assign(unavailable(), { status: response.status });
      const raw = (await response.text()).trim().replace(/^for\s*\(;;\);\s*/, '');
      try {
        return JSON.parse(raw);
      } catch {
        // Relay can send newline-delimited chunks. The history connection is in the first payload.
        return JSON.parse(raw.split('\n', 1)[0]);
      }
    };
  }

  function pages(id, signal) {
    const routeID = threadID(id);
    const usedCursors = new Set();
    const usedAnchors = new Set();
    let read;
    let batchSize = historyPageSize;
    let thread;
    let nextPage;
    let head;
    let oldest;

    async function query(name, variables) {
      read ??= reader(await sessionConfig(signal), signal);
      return read(name, variables);
    }

    async function readPage(request, size) {
      let result;
      try {
        result = await request(size);
      } catch (error) {
        if (size === fallbackPageSize || error.status !== 400) throw error;
      }
      const needsSmallerPage = size > fallbackPageSize && (!result || array(result.errors).some((error) =>
        /(?:page size|page count|argument .?first|first .{0,30}(?:at most|maximum))/i.test(error?.message)));
      return needsSmallerPage
        ? { result: await request(fallbackPageSize), size: fallbackPageSize }
        : { result, size };
    }

    async function readFirst() {
      let wrapper = preloadedThread(routeID);
      if (!wrapper) {
        const { result } = await readPage((size) => query('IGDThreadDetailQuery', {
          thread_fbid: routeID,
          min_uq_seq_id: null,
          __relay_internal__pv__IGDEnableOffMsysChatThemesQErelayprovider: false,
          __relay_internal__pv__PolarisAIGMAccountLabelEnabledrelayprovider: false,
          [relayPageCount]: size,
        }), historyPageSize);
        wrapper = result?.data?.get_slide_thread_nullable;
      }
      if (!matchesThread(wrapper, routeID)) throw unavailable();
      const info = wrapper.as_ig_direct_thread;
      const fbid = threadID(info.thread_fbid) ?? threadID(info.id) ?? threadID(wrapper.id);
      return {
        connection: info.slide_messages,
        fbid,
        aliases: [fbid, info.id, wrapper.id].filter(Boolean).map(String),
      };
    }

    async function readOlder({ cursor, anchor }) {
      const { result, size } = await readPage((count) => query('IGDMessageListOffMsysQuery', {
        id: thread.fbid, after: cursor, first: count, before: null, last: null,
        newer_than_message_id: null, older_than_message_id: cursor ? null : anchor,
        [relayPageCount]: count,
      }), batchSize);
      batchSize = size;
      const page = result?.data?.fetch__SlideThread;
      const match = page?.as_ig_direct_thread;
      const responseID = match?.thread_fbid ?? match?.id ?? page?.id;
      if (!match || !thread.aliases.includes(String(responseID))) throw unavailable();
      return match.slide_messages;
    }

    function messageID(node) {
      const value = node?.id ?? node?.message_id;
      return typeof value === 'string' && value.length <= 256 && value ? value : null;
    }

    return async function next(cachedCheckpoint) {
      try {
        if (thread && (!thread.fbid || !nextPage || (!nextPage.cursor && !nextPage.anchor))) {
          thread = nextPage = oldest = null;
          usedCursors.clear();
          usedAnchors.clear();
          throw unavailable();
        }
        const first = !thread;
        const [details, saved] = first ? await Promise.all([readFirst(), cachedCheckpoint]) : [thread, null];
        const connection = first ? details.connection : await readOlder(nextPage);
        if (!Array.isArray(connection?.edges)) throw unavailable();
        const items = connection.edges.map((edge) => edge?.node).filter((node) =>
          node && (node.thread_fbid == null || threadID(node.thread_fbid) === details.fbid));

        if (nextPage?.cursor) usedCursors.add(nextPage.cursor);
        else if (nextPage?.anchor) usedAnchors.add(nextPage.anchor);
        if (first) head = messageID(items[0]);
        const { end_cursor: endCursor, has_next_page: hasOlder } = connection.page_info ?? {};
        let complete = hasOlder === false;
        oldest = messageID(items.at(-1)) ?? oldest;
        const cursor = [endCursor, connection.edges.at(-1)?.cursor].find((value) =>
          typeof value === 'string' && value && !usedCursors.has(value)) ?? null;
        let request = { cursor, anchor: oldest && !usedAnchors.has(oldest) ? oldest : null };
        if (first && saved?.fbid === details.fbid && saved.head && items.some((item) => messageID(item) === saved.head)) {
          complete ||= saved.complete === true;
          if (typeof saved.anchor === 'string' && saved.anchor.length <= 256 && saved.anchor) {
            oldest = saved.anchor;
            request = { cursor: null, anchor: oldest, fallback: request };
          }
        }
        thread = { fbid: details.fbid, aliases: details.aliases };
        nextPage = complete ? null : request;
        const checkpoint = head && details.fbid && (oldest || complete)
          ? { head, anchor: oldest, fbid: details.fbid, complete } : null;
        return { items, more: !complete, checkpoint };
      } catch (error) {
        const invalidPage = error.status == null && error.name === 'Error';
        // A rejected checkpoint can fall back to the first page's live cursor.
        if (nextPage?.fallback && (error.status === 400 || invalidPage)) nextPage = nextPage.fallback;
        if (invalidPage || error.status === 401 || error.status === 403) read = undefined;
        throw error;
      }
    };
  }

  function attachment(asset, kind, signedMedia) {
    if (!asset || !kind) return [];
    const poster = signedMedia(asset.preview_cdn_url) ?? signedMedia(asset.preview_cdn_fallback_url);
    const url = signedMedia(asset.attachment_cdn_url) ?? signedMedia(asset.attachment_cdn_fallback_url)
      ?? (kind === 'photo' ? poster : null);
    return url ? [{ key: `${kind}:${new URL(url).pathname}`, kind, url, poster }] : [];
  }

  function mixedKind(asset) {
    if (Number(asset?.attachment_type) === 2) return 'photo';
    if (Number(asset?.attachment_type) === 4) return 'video';
    if (asset?.attachment_type == null && asset?.__typename === 'SlideMessagingImageAttachment') return 'photo';
    if (asset?.attachment_type == null && asset?.__typename === 'SlideMessagingVideoAttachment') return 'video';
    return null;
  }

  function fromMessage(message, signedMedia, linkItem) {
    const content = message.content;
    if (!content || message.is_unsent || message.is_deleted || message.is_ephemeral || message.is_view_once
      || Number(message.expiration_timestamp_ms) > 0 || Number(message.view_expiration_timestamp_ms) > 0) return [];
    switch (content.__typename) {
      case 'SlideMessageImageContent':
        return array(content.attachments).flatMap((asset) => attachment(asset, 'photo', signedMedia));
      case 'SlideMessageVideosContent':
        return array(content.videos).flatMap((asset) => attachment(asset, 'video', signedMedia));
      case 'SlideMessageMultiMediaContent':
        return array(content.ordered_photo_video_attachments).flatMap((asset) => attachment(asset, mixedKind(asset), signedMedia));
      case 'SlideMessageRavenImageContent':
      case 'SlideMessageRavenVideoContent': {
        if (content.view_mode !== 2) return [];
        const kind = content.__typename === 'SlideMessageRavenVideoContent' ? 'video' : 'photo';
        return attachment(content.attachment, kind, signedMedia);
      }
      case 'SlideMessageXMAContent': {
        const card = content.xma;
        const preview = card?.preview_image ?? card?.xmaPreviewImage;
        const poster = signedMedia(preview?.url) ?? signedMedia(preview?.fallback_url);
        const item = linkItem(card?.target_url, poster);
        if (item) return [item];
        break;
      }
      case 'SlideMessageText':
        break;
      default:
        return [];
    }
    const text = message.text_body || content.text_body || content.xma_text_body;
    if (typeof text !== 'string') return [];
    return (text.match(/https?:\/\/[^\s<>"']+/gi) ?? []).flatMap((url) => {
      const item = linkItem(url.replace(/[.,!?;)\]]+$/, ''));
      return item ? [item] : [];
    });
  }

  return { pages, fromMessage, accountID };
})();
