const instagramChatCache = (() => {
  'use strict';

  const extensionAPI = globalThis.browser ?? globalThis.chrome;
  const storage = extensionAPI?.extension?.inIncognitoContext ? null : extensionAPI?.storage?.local;
  const namespace = `instagram-gallery-v1:${location.hostname}:`;
  const saveMessage = 'save-instagram-gallery';
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  const maxChats = 24;
  const maxItems = 240;
  const maxBytes = 160 * 1024;

  function key(account, thread) {
    return account && account !== '0' ? namespace + account + ':' + thread : null;
  }

  function unexpiredURL(raw, now) {
    if (typeof raw !== 'string') return null;
    const expiry = URL.parse(raw)?.searchParams.get('oe');
    if (expiry && /^[0-9a-f]{8}$/i.test(expiry) && parseInt(expiry, 16) * 1000 <= now) return null;
    return raw;
  }

  async function load(cacheKey) {
    const empty = { items: [], checkpoint: null };
    if (!storage || !cacheKey) return empty;
    try {
      const record = (await storage.get(cacheKey))[cacheKey];
      const now = Date.now();
      if (!record || record.savedAt < now - maxAge || !Array.isArray(record.items)) return empty;
      const items = record.items.map((item) => ({
        ...item,
        url: unexpiredURL(item.url, now),
        poster: unexpiredURL(item.poster, now),
      }));
      const stale = items.some((item, index) => (record.items[index].url && !item.url)
        || (record.items[index].poster && !item.poster));
      return { items, checkpoint: stale ? null : record.checkpoint };
    } catch {
      return empty;
    }
  }

  async function persist(cacheKey, entries, checkpoint) {
    const indexKey = cacheKey.split(':', 2).join(':') + ':index';
    const stored = await storage.get([indexKey, cacheKey]);
    const now = Date.now();
    const previous = stored[cacheKey];
    const older = previous?.savedAt >= now - maxAge ? previous.items : [];
    const merged = new Map(entries.map((item) => [item.key, item]));
    for (const item of older ?? []) {
      const incoming = merged.get(item.key);
      if (!incoming || item.observedAt > incoming.observedAt) merged.set(item.key, item);
    }
    const encoder = new TextEncoder();
    const items = [];
    let bytes = 0;
    for (const item of merged.values()) {
      if (items.length >= maxItems) break;
      const size = encoder.encode(JSON.stringify(item)).byteLength + 1;
      if (bytes + size > maxBytes) continue;
      items.push(item);
      bytes += size;
    }
    const index = { ...stored[indexKey], [cacheKey]: now };
    const keys = Object.keys(index).sort((first, second) => index[second] - index[first]);
    const expired = keys.filter((entry, position) => position >= maxChats || index[entry] < now - maxAge);
    for (const entry of expired) delete index[entry];
    const progress = checkpoint === undefined ? previous?.checkpoint : checkpoint;
    await storage.set({ [indexKey]: index, [cacheKey]: {
      savedAt: now,
      items,
      checkpoint: items.length === merged.size ? progress ?? null : null,
    } });
    if (expired.length) await storage.remove(expired);
  }

  async function save(cacheKey, entries, checkpoint) {
    if (!storage || !cacheKey || (!entries.length && checkpoint === undefined)) return;
    try {
      await extensionAPI.runtime.sendMessage({ type: saveMessage, cacheKey, entries, checkpoint });
    } catch {
      // The live gallery can continue if local storage is unavailable.
    }
  }

  if (['chrome-extension:', 'moz-extension:'].includes(location.protocol)) {
    let writes = Promise.resolve();
    extensionAPI.runtime.onMessage.addListener((message, sender, reply) => {
      if (message?.type !== saveMessage || sender.tab?.incognito || !Array.isArray(message.entries)) return;
      const origin = URL.parse(sender.url ?? '');
      if (origin?.protocol !== 'https:' || !/^(?:www\.)?instagram\.com$/.test(origin.hostname)) return;
      const match = /^instagram-gallery-v1:([^:]+):[1-9]\d{0,39}:\d{1,40}$/.exec(message.cacheKey);
      if (match?.[1] !== origin.hostname) return;
      const write = writes.then(() => persist(message.cacheKey, message.entries, message.checkpoint));
      writes = write.catch(() => {});
      write.then(() => reply(true), () => reply(false));
      return true;
    });
  }

  return { key, load, save };
})();
