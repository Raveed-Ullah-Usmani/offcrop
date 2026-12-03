import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const extension = process.env.EXTENSION_DIR ? resolve(process.env.EXTENSION_DIR) : fileURLToPath(new URL('../extension', import.meta.url));
const cdnOrigin = 'https://audio.cdninstagram.com';
const artwork = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
const matches = (code, body = '') => `<article id="post-${code}">
  <header>@creator</header><img src="${artwork}" alt="Post image">
  <a href="/p/${code}/"><time>Today</time></a>${body}
</article>`;
const chatPhoto = (name) => `<img width="110" height="90" alt="Shared photo" src="${cdnOrigin}/chat/${name}.gif">`;
const chatRow = (body, attributes = '') => `<div role="row" ${attributes}>${body}</div>`;
const narrowChat = `
  <div style="display:grid;grid-template-columns:32% 46% 22%;height:760px">
    <div>Messages</div>
    <div style="display:flex;flex-direction:column;min-width:0"><div>Conversation</div>
      <div id="details-thread" style="height:670px;overflow-y:auto;text-align:right">
        <div><button>${chatPhoto('aligned-right')}</button></div>
        <div><video src="${cdnOrigin}/chat/gallery-video.wav" width="110" height="90" preload="none"></video></div>
        <div><a href="/reel/Shared/">${chatPhoto('sidebar-reel')}</a></div>
        <div><a href="/p/Shared/">${chatPhoto('sidebar-post')}</a></div>
        <div><a href="https://example.com/shared/page">Shared page</a></div>
      </div>
      <div contenteditable="true" aria-placeholder="Message..." style="width:calc(100% - 50px)">Message</div>
    </div>
    <aside id="chat-details"><div><span>Details</span></div><div>Mute messages</div><div>Members</div>
      <div><button>Block</button><button>Report</button><button>Delete chat</button></div>
    </aside>
  </div>`;
const largePost = (code, height) => `<article id="post-${code}">
  <img src="${artwork}" alt="Photo ${code}" style="display:block;width:400px;height:${height}px">
  <a href="/p/${code}/"><time>Today</time></a>
</article>`;
const floatingRow = (body) => `<div role="article" aria-roledescription="message">${body}</div>`;
const floatingChat = `
  <main><article>${chatPhoto('outside-floating')}</article></main>
  <div role="dialog" aria-label="Messages" style="position:fixed;right:20px;top:16px;width:420px;background:#242628;color:white">
    <header style="display:flex;justify-content:space-between;align-items:center"><h2>Sample chat</h2>
      <button aria-label="Close chat" onclick="this.closest('[role=dialog]').remove()">×</button>
    </header>
    <div style="height:300px;overflow-y:auto">
      ${floatingRow(chatPhoto('received'))}
      ${floatingRow(chatPhoto('sent'))}
      ${floatingRow(`<div role="button" tabindex="0" onclick="document.body.dataset.reel='opened'">
        <img width="35" height="35" src="${cdnOrigin}/chat/avatar.gif" alt="">
        <a href="/sample_creator/">Sample creator</a>${chatPhoto('reel-cover')}
        <svg role="img" aria-label="Clip" width="16" height="16"></svg>
      </div>`)}
      ${floatingRow(`<a href="https://example.com/shared">Shared link</a>`)}
    </div>
    <div role="textbox" contenteditable="true" aria-placeholder="Message...">Message</div>
  </div>`;
const chat = `
  <aside>${chatPhoto('outside')}</aside>
  <main><header><button type="button" aria-label="Conversation information">Info</button></header>
  <div id="chat-scroll" style="height:160px;overflow:auto">
    <div role="grid" aria-label="Messages">
      ${chatRow(chatPhoto('first'))}
      ${chatRow(chatPhoto('temporary'), 'data-view-once')}
      ${chatRow(`<a href="/p/B/">${chatPhoto('post-preview')}</a>`)}
      ${chatRow(`<video src="${cdnOrigin}/chat/clip.wav" width="110" height="90" preload="none"></video>`)}
    </div>
  </div><div role="textbox" contenteditable="true">Message</div></main>`;

const historyRows = (marker, attachment = '') => Array.from({ length: 6 }, (_, index) =>
  chatRow(index === 2 && attachment ? attachment : `${marker} message ${index}`, 'style="height:72px"')).join('');
const historyChat = `
  <div style="display:grid;grid-template-columns:32% 46% 22%">
    <div>Messages</div>
    <main><div id="history-scroll" style="height:225px;overflow-y:auto">
      <div role="grid">${historyRows('Recent')}</div>
    </div><div contenteditable="true" aria-placeholder="Message...">Message</div></main>
    <aside id="chat-details"><div>Details</div><div>Members</div></aside>
  </div>
  <script>
    const batches = ${JSON.stringify([
      historyRows('Earlier text'),
      historyRows('Older photo', `<img width="40" height="40" alt="Open photo" src="${cdnOrigin}/chat/old-photo.gif">`),
      historyRows('Oldest text', `<span data-view-once><img width="130" height="95" alt="Open photo" src="${cdnOrigin}/chat/once.gif"></span>`),
    ])};
    const scroller = document.getElementById('history-scroll');
    scroller.scrollTop = scroller.scrollHeight;
    let busy = false;
    scroller.addEventListener('scroll', () => {
      if (scroller.scrollTop > 1 || busy || !batches.length) return;
      busy = true;
      setTimeout(() => {
        document.querySelector('[role=grid]').innerHTML = batches.shift();
        scroller.scrollTop = scroller.scrollHeight;
        busy = false;
      }, 80);
    });
  </script>`;

const remoteThreadID = '34028236684171030128148484212268567';
const remoteThreadFBID = '77712345678912345';
const olderCursor = 'page two /?&=';
const relayConfig = `<script type="application/json">{"define":[["DTSGInitialData",[],{"token":"fixture-dtsg"}],
  ["LSD",[],{"token":"fixture-lsd"}],["InstagramWebFBID",[],{"instagram_web_fbid":"4567"}],
  ["SiteData",[],{"haste_session":"fixture-haste","__spin_r":1234567,"__spin_b":"trunk","__spin_t":1800000000}]]}</script>`;
const remotePhoto = (name) => ({ attachment_type: 2, attachment_cdn_url: `${cdnOrigin}/chat/${name}.gif` });
const remoteVideo = (name) => ({ attachment_type: 4, attachment_cdn_url: `${cdnOrigin}/chat/${name}.wav` });
const slide = (type, fields, nodeFields = {}) => ({ content: { __typename: type, ...fields }, ...nodeFields });
const imageMessage = (name, nodeFields) => slide('SlideMessageImageContent', { attachments: [remotePhoto(name)] }, nodeFields);
const reelMessage = (code, cover) => slide('SlideMessageXMAContent', {
  xma: { target_url: `https://www.instagram.com/reel/${code}/`, xmaPreviewImage: { url: remotePhoto(cover).attachment_cdn_url } },
});
const recentReels = ['recent-reel-a', 'recent-reel-b'].map((name) => chatRow(
  `<button>${chatPhoto(name)}<svg aria-label="Clip" width="16" height="16"></svg></button>`
)).join('');
function remotePage(key, items = [], { fbid = key, cursor = null, paginated = false } = {}) {
  const data = {
    [paginated ? 'fetch__SlideThread' : 'get_slide_thread_nullable']: {
      id: fbid,
      as_ig_direct_thread: {
        id: fbid,
        ...(paginated ? {} : { thread_key: key, thread_fbid: fbid }),
        slide_messages: { edges: items.map((node) => ({ node })), page_info: { has_next_page: Boolean(cursor), end_cursor: cursor } },
      },
    },
  };
  return { data };
}

const warmThreadID = '8888';
const warmThreadFBID = '9999';
const warmPhoto = (name) => slide('SlideMessageImageContent', {
  attachments: [{ ...remotePhoto(name), preview_cdn_url: `${cdnOrigin}/chat/${name}-thumb.gif` }],
});
const warmRelayPage = remotePage(warmThreadID, [warmPhoto('warm-recent')], { fbid: warmThreadFBID, cursor: 'warm1' });
const unrelatedRelayPage = remotePage('7777', [imageMessage('unrelated-preload')]);
const warmRelayScript = `<script type="application/json" data-sjs>${JSON.stringify({ require: [
  ['ScheduledServerJS', 'handle', null, [{ __bbox: { require: [
    ['RelayPrefetchedStreamCache', 'next', [], ['thread', { __bbox: { result: warmRelayPage } }]],
    ['RelayPrefetchedStreamCache', 'next', [], ['other', { __bbox: { result: unrelatedRelayPage } }]],
  ] } }]],
] })}</script>`;

function waveFixture() {
  const frequency = 8000;
  const sampleCount = frequency * 10;
  const bytes = Buffer.alloc(44 + sampleCount * 2);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(frequency, 24);
  bytes.writeUInt32LE(frequency * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(sampleCount * 2, 40);
  for (let sample = 0; sample < sampleCount; sample++) {
    bytes.writeInt16LE(Math.round(Math.sin(sample * 2 * Math.PI * 220 / frequency) * 1000), 44 + sample * 2);
  }
  return bytes;
}

function music(title, url, start = 2000, duration = 1700) {
  return { music_info: {
    music_asset_info: { title, display_artist: 'Test Artist', progressive_download_url: url },
    music_consumption_info: { audio_asset_start_time_in_ms: start, overlap_duration_in_ms: duration },
  } };
}

const items = {
  1: { code: 'B', media_type: 1, music_metadata: music('Photo track', `${cdnOrigin}/photo.wav`) },
  2: { code: 'C', media_type: 8, music_metadata: music('Carousel track', `${cdnOrigin}/carousel.wav`, 1000, 4000),
    carousel_media: [{ media_type: 1 }, { media_type: 1 }] },
  3: { code: 'D', media_type: 1, music_metadata: null },
  4: { code: 'E', media_type: 2, music_metadata: music('Video track', `${cdnOrigin}/video.wav`) },
  5: { code: 'F', media_type: 1, music_metadata: music('Wrong host', 'https://example.org/wrong.wav') },
  6: { code: 'G', media_type: 1, music_metadata: music('Unavailable track', `${cdnOrigin}/unavailable.wav`) },
};

async function browserFixture(t, { allowAutoplay = false } = {}) {
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_BIN || '/usr/bin/chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      `--autoplay-policy=${allowAutoplay ? 'no-user-gesture-required' : 'document-user-activation-required'}`],
    viewport: { width: 1100, height: 800 },
  });
  t.after(() => context.close());
  await context.addCookies([
    { name: 'fixture_session', value: 'test-session', url: 'https://www.instagram.com/' },
    { name: 'ds_user_id', value: '2468', url: 'https://www.instagram.com/' },
  ]);
  const [page] = context.pages();
  const lookups = [];
  const downloads = [];
  const historyRequests = [];
  await page.route('https://www.instagram.com/**', async (route) => {
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    const id = pathname.match(/^\/api\/v1\/media\/(\d+)\/info\/$/)?.[1];
    if (id) {
      lookups.push({ id, app: request.headers()['x-ig-app-id'], cookies: await request.headerValue('cookie') });
      return route.fulfill({ json: { items: items[id] ? [items[id]] : [] } });
    }
    if (pathname === '/direct/inbox/') {
      historyRequests.push({ thread: 'session', cursor: null, cookies: await request.headerValue('cookie'), method: request.method() });
      return route.fulfill({ contentType: 'text/html', body: relayConfig });
    }
    if (pathname === '/api/graphql') {
      const form = new URLSearchParams(request.postData());
      const { thread_fbid, id, after, first } = JSON.parse(form.get('variables'));
      const requestedThread = thread_fbid ?? id;
      const name = form.get('fb_api_req_friendly_name');
      historyRequests.push({ thread: requestedThread, cursor: after ?? null, first, cookies: await request.headerValue('cookie'),
        method: request.method(), name, documentID: form.get('doc_id'), dtsg: form.get('fb_dtsg'),
        lsd: request.headers()['x-fb-lsd'], viewer: form.get('av') });
      if (requestedThread === remoteThreadID) {
        return route.fulfill({ json: remotePage(remoteThreadID, [
          reelMessage('RecentReelA', 'recent-reel-a'), reelMessage('RecentReelB', 'recent-reel-b'),
        ], { fbid: remoteThreadFBID, cursor: olderCursor }) });
      }
      if (requestedThread === remoteThreadFBID) {
        const page = remotePage(null, [
          imageMessage('server-old-photo'),
          slide('SlideMessageRavenImageContent', { view_mode: 2, attachment: remotePhoto('keep-in-chat') }),
          slide('SlideMessageMultiMediaContent', { ordered_photo_video_attachments: [remotePhoto('carousel-still'), remoteVideo('server-old-video')] }),
          slide('SlideMessageRavenImageContent', { view_mode: 0, attachment: remotePhoto('one-time') }),
          slide('SlideMessageRavenImageContent', { view_mode: 1, attachment: remotePhoto('replay-only') }),
          imageMessage('expiring', { expiration_timestamp_ms: '1800000000000' }),
          imageMessage('other-thread', { thread_fbid: '444' }),
          reelMessage('AnOldReel', 'server-reel'),
          slide('SlideMessageText', { text_body: 'Check this (https://example.com/older).' }),
        ], { fbid: remoteThreadFBID, paginated: true });
        return route.fulfill({ contentType: 'application/json', body: 'for (;;);' + JSON.stringify(page) + '\n{"extensions":{}}' });
      }
      if (requestedThread === '555') return route.fulfill({ status: 403 });
      if (requestedThread === '666') {
        return route.fulfill({ json: remotePage('667', [imageMessage('other-chat')]) });
      }
      return route.fulfill({ json: remotePage(requestedThread) });
    }
    if (search.startsWith('?author=')) return route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <main><article id="post-B" style="width:400px;position:relative">
        <header style="position:absolute;top:16px;left:16px;display:flex;align-items:flex-start;gap:10px">
          <a href="/creator/" aria-label="Creator profile"><img width="32" height="32" src="${artwork}" alt=""></a>
          <div><a id="post-author" href="/creator/" style="display:block">creator</a>
            ${search === '?author=suggested' ? '<span id="post-suggestion" style="display:block">Suggested for you</span>' : ''}
            ${search === '?author=rotating' ? `<div style="height:0;overflow:hidden;pointer-events:none;visibility:hidden">
              <div><span>Suggested for you</span></div><div><a href="/explore/locations/1/sample-city/">Sample City</a></div>
            </div><div id="native-byline" style="height:18px"><a href="/explore/locations/1/sample-city/" style="visibility:visible">Sample City</a></div>` : ''}</div>
        </header>
        <img src="${artwork}" alt="Author fixture" style="display:block;width:400px;height:340px">
        <a href="/p/B/"><time>Today</time></a>
      </article></main>` });
    const body = search === '?remote=1' && pathname.includes(remoteThreadID)
      ? historyChat.replace('role="grid">', `role="grid">${recentReels}`)
      : search === '?warm=1' ? historyChat.replace('<aside id="chat-details">', '<aside id="chat-details" hidden>')
      : ['?history=1', '?remote=1'].includes(search) ? historyChat : search === '?details=1' ? narrowChat
      : search === '?footer=1' ? `<main>${largePost('B', 686)}${largePost('C', 470)}</main>
          <nav style="position:fixed;bottom:0;inset-inline:0;z-index:8;height:78px;background:#101317">Navigation</nav>
          <div style="height:800px"></div>`
      : search === '?floating=1' ? floatingChat : pathname.includes('/direct/t/') ? chat : pathname === '/p/B/'
      ? `<main><img src="${artwork}" alt="Post image" style="display:block;width:400px;height:340px"></main>`
      : `<main>${matches('B')}${matches('C')}${matches('D')}${matches('E')}${matches('F')}${matches('G')}</main>`;
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Instagram fixture</title>
      ${search === '?remote=1' ? '' : relayConfig}${search === '?warm=1' ? warmRelayScript : ''}
      <style>article { min-height:${search === '?autoplay=1' ? 575 : 100}px } main > img, article img { width:30px; height:30px }</style>${body}` });
  });
  const bytes = waveFixture();
  await page.route(`${cdnOrigin}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    downloads.push(path);
    if (path.endsWith('.gif')) return route.fulfill({ contentType: 'image/gif', body: Buffer.from(artwork.split(',')[1], 'base64') });
    if (path === '/unavailable.wav') return route.fulfill({ status: 404 });
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
    if (!range) return route.fulfill({ contentType: 'audio/wav', body: bytes, headers: { 'Accept-Ranges': 'bytes' } });
    const start = Number(range[1]);
    const end = range[2] ? Number(range[2]) : bytes.length - 1;
    return route.fulfill({ status: 206, contentType: 'audio/wav', body: bytes.subarray(start, end + 1),
      headers: { 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Accept-Ranges': 'bytes' } });
  });
  return { page, lookups, downloads, historyRequests };
}

test('plays the attached clip inside photo and carousel posts', { timeout: 30000 }, async (t) => {
  const { page, lookups, downloads } = await browserFixture(t);
  await page.goto('https://www.instagram.com/');
  const photo = page.locator('#post-B');
  const carousel = page.locator('#post-C');
  await photo.getByText('Test Artist · Photo track').waitFor();
  assert.equal(await photo.locator('[data-over-photo]').count(), 0);
  await carousel.getByText('Test Artist · Carousel track').waitFor();
  await page.locator('#post-G').getByRole('button', { name: 'Play music' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('article').length === 6);
  assert.deepEqual(lookups.map(({ id }) => id).sort(), ['1', '2', '3', '4', '5', '6']);
  assert.ok(lookups.every(({ app, cookies }) => app === '936619743392459' && cookies?.includes('fixture_session=')));
  assert.equal(await page.getByRole('button', { name: 'Play music' }).count(), 3);
  assert.deepEqual(downloads, []);

  await photo.getByRole('button', { name: 'Play music' }).click();
  await page.waitForFunction(() => {
    const audio = document.querySelector('#post-B audio');
    return audio && !audio.paused && !audio.seeking && audio.currentTime > 2;
  });
  await photo.getByRole('button', { name: 'Pause music' }).click();
  const pausedAt = await photo.locator('audio').evaluate((audio) => {
    if (!audio.paused) throw new Error('Expected the clip to pause');
    return audio.currentTime;
  });
  await photo.getByRole('button', { name: 'Play music' }).click();
  assert.ok(await photo.locator('audio').evaluate((audio) => audio.currentTime) >= pausedAt);
  await photo.locator('audio').waitFor({ state: 'detached', timeout: 4000 });
  await photo.getByRole('button', { name: 'Play music' }).waitFor();

  await photo.getByRole('button', { name: 'Play music' }).click();
  await carousel.getByRole('button', { name: 'Play music' }).click();
  assert.equal(await photo.locator('audio').count(), 0);
  await page.waitForFunction(() => {
    const audio = document.querySelector('#post-C audio');
    return audio && !audio.paused && !audio.seeking && audio.currentTime >= 1;
  });
  await page.locator('#post-G').getByRole('button', { name: 'Play music' }).click();
  await page.getByRole('status').getByText('Music unavailable').waitFor();
  assert.equal(await carousel.locator('audio').count(), 0);
  assert.ok(downloads.includes('/carousel.wav'));
});

test('supports direct permalinks and clears playback when a post leaves the viewport', { timeout: 20000 }, async (t) => {
  const { page, lookups } = await browserFixture(t);
  await page.goto('https://www.instagram.com/p/B/');
  const button = page.getByRole('button', { name: 'Play music' });
  await page.locator('[data-over-photo]').waitFor({ state: 'attached' });
  const initialPhoto = await page.getByAltText('Post image').boundingBox();
  const initialButton = await button.boundingBox();
  const credit = await page.locator('.post-music-credit').boundingBox();
  assert.ok(Math.abs(credit.x - initialPhoto.x - 10) <= 1);
  assert.ok(Math.abs(credit.y - initialPhoto.y - 9) <= 1);
  assert.ok(Math.abs(initialPhoto.x + initialPhoto.width - initialButton.x - initialButton.width - 12) <= 1);
  assert.ok(Math.abs(initialPhoto.y + initialPhoto.height - initialButton.y - initialButton.height - 12) <= 1);
  assert.equal(initialButton.width, initialButton.height);
  await page.getByAltText('Post image').evaluate((image) => { image.style.height = '250px'; });
  await page.waitForFunction(() => {
    const photo = document.querySelector('img').getBoundingClientRect();
    const button = document.querySelector('[data-over-photo] button').getBoundingClientRect();
    return Math.abs(photo.bottom - button.bottom - 12) <= 1;
  });
  await button.click();
  await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 2);
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '150vh';
    document.body.append(spacer);
    window.scrollTo(0, document.body.scrollHeight);
  });
  await page.locator('audio').waitFor({ state: 'detached', timeout: 1200 });
  assert.equal(lookups.length, 1);
});

test('follows the open post dialog without attaching to a share dialog', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/');
  await page.locator('#post-B').getByRole('button', { name: 'Play music' }).waitFor();
  await page.evaluate(({ html, artwork }) => {
    history.pushState(null, '', '/p/C/');
    const post = document.createElement('dialog');
    post.id = 'post-dialog';
    post.innerHTML = html;
    document.body.append(post);
    post.showModal();
    const share = document.createElement('dialog');
    share.id = 'share-dialog';
    share.innerHTML = `<img src="${artwork}" alt="Profile picture">`;
    document.body.append(share);
    share.showModal();
  }, { html: matches('C'), artwork });
  await page.locator('#post-dialog').getByText('Test Artist · Carousel track').waitFor();
  assert.equal(await page.locator('#share-dialog button').count(), 0);
  assert.equal(await page.locator('main [data-instagram-post-music]').count(), 0);
});

test('aligns the music credit under the existing author without moving the speaker', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/?author=1');
  const credit = page.locator('.post-music-credit');
  await credit.waitFor();
  assert.equal(await page.locator('header a').count(), 2);
  const author = await page.locator('#post-author').boundingBox();
  const byline = await credit.boundingBox();
  assert.ok(Math.abs(byline.x - author.x) <= 1);
  assert.ok(Math.abs(byline.y - author.y - author.height - 2) <= 1);
  assert.equal(await credit.evaluate((node) => getComputedStyle(node).fontSize), '12px');
  const speaker = await page.getByRole('button', { name: 'Play music' }).boundingBox();
  const photo = await page.getByAltText('Author fixture').boundingBox();
  assert.ok(Math.abs(photo.y + photo.height - speaker.y - speaker.height - 12) <= 1);
});

test('slides the suggested label and track up through one clipped line', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/?author=suggested');
  const label = page.locator('#post-suggestion');
  const carousel = page.locator('[data-offcrop-cycle-credit] .post-music-credit');
  await carousel.waitFor();
  assert.equal(await label.isVisible(), false);
  const positions = await carousel.evaluate((slot) => {
    const byline = slot.querySelector('.post-music-byline');
    const animation = byline.getAnimations()[0];
    const duration = animation.effect.getComputedTiming().duration;
    animation.pause();
    const slotBounds = slot.getBoundingClientRect();
    const native = document.querySelector('#post-suggestion').getBoundingClientRect();
    const at = (fraction) => {
      animation.currentTime = duration * fraction;
      return Array.from(byline.children, (line) => line.getBoundingClientRect().top - slotBounds.top);
    };
    return { duration, clipped: getComputedStyle(slot).overflow === 'hidden', aligned: Math.abs(slotBounds.x - native.x) <= 1,
      first: at(.1), incomingTrack: at(.395), track: at(.6), incomingSuggestion: at(.965), repeated: at(.999) };
  });
  assert.equal(positions.duration, 3600);
  assert.ok(positions.clipped && positions.aligned);
  assert.deepEqual(positions.first, [0, 15, 30]);
  assert.ok(positions.incomingTrack[0] < 0 && positions.incomingTrack[0] > -15);
  assert.ok(positions.incomingTrack[1] > 0 && positions.incomingTrack[1] < 15);
  assert.deepEqual(positions.track, [-15, 0, 15]);
  assert.ok(positions.incomingSuggestion[1] < 0 && positions.incomingSuggestion[1] > -15);
  assert.ok(positions.incomingSuggestion[2] > 0 && positions.incomingSuggestion[2] < 15);
  assert.ok(Math.abs(positions.repeated[2]) <= 1);
  await label.evaluate((node) => { node.firstChild.nodeValue = ' '; });
  await carousel.waitFor({ state: 'detached' });
  await page.locator('.post-music-title').waitFor();
  assert.equal(await label.getAttribute('data-offcrop-hide-native-byline'), null);
});

test('keeps both native carousel labels and hides the live layer as Instagram changes it', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/?author=rotating');
  const original = page.locator('#native-byline');
  const carousel = page.locator('[data-offcrop-cycle-credit="3"] .post-music-byline');
  await carousel.waitFor();
  assert.equal(await original.evaluate((node) => getComputedStyle(node).opacity), '0');
  assert.deepEqual(await carousel.locator(':scope > *').allTextContents(), [
    'Suggested for you', 'Sample City', '♪Test Artist · Photo track', 'Suggested for you',
  ]);
  const location = carousel.getByRole('link', { name: 'Sample City' });
  assert.equal(await location.getAttribute('href'), 'https://www.instagram.com/explore/locations/1/sample-city/');
  await original.evaluate((node) => { node.textContent = 'Suggested for you'; });
  assert.equal(await original.evaluate((node) => getComputedStyle(node).opacity), '0');
  await location.focus();
  assert.equal(await location.evaluate((node) => {
    const line = node.getBoundingClientRect();
    return line.top - node.closest('.post-music-credit').getBoundingClientRect().top;
  }), 0);
});

test('autoplays with sound and switches tracks as another post comes into view', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t, { allowAutoplay: true });
  await page.goto('https://www.instagram.com/?autoplay=1');
  const photo = page.locator('#post-B');
  const carousel = page.locator('#post-C');
  await page.waitForFunction(() => {
    const audio = document.querySelector('#post-B audio');
    return audio && !audio.muted && audio.volume === 1 && !audio.paused && audio.currentTime > 2;
  });
  await photo.getByRole('button', { name: 'Pause music' }).click();
  await page.evaluate(() => window.scrollBy(0, 1));
  assert.equal(await photo.locator('audio').evaluate((audio) => audio.paused), true);
  await carousel.evaluate((card) => card.scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => {
    const audio = document.querySelector('#post-C audio');
    return audio && !audio.muted && !audio.paused && audio.currentTime > 1;
  });
  assert.equal(await photo.locator('audio').count(), 0);
});

test('leaves chat headers and floating conversations free of extension controls', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  for (const url of ['https://www.instagram.com/direct/t/123/', 'https://www.instagram.com/?floating=1']) {
    await page.goto(url);
    assert.equal(await page.locator('[data-chat-media]').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Media gallery' }).count(), 0);
  }
});

test('shows categorized media directly inside Details even without message roles', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/direct/t/123/?details=1');
  const gallery = page.locator('#chat-details').getByRole('region', { name: 'Shared media' });
  const uploads = gallery.getByRole('tab', { name: 'Photos & videos' });
  const shared = gallery.getByRole('tab', { name: 'Posts & Reels' });
  const links = gallery.getByRole('tab', { name: 'Links' });
  await gallery.getByRole('button', { name: 'Open video 1' }).waitFor();
  assert.equal(await gallery.evaluate((node) => node.previousElementSibling.textContent.trim()), 'Members');
  assert.equal(await gallery.evaluate((node) => node.nextElementSibling.querySelector('button').textContent), 'Block');
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(await uploads.getAttribute('aria-selected'), 'true');
  assert.equal(await gallery.locator('.ig-chat-media-tile').count(), 2);
  assert.equal(await gallery.locator('img[src$="/aligned-right.gif"]').count(), 1);
  await uploads.press('ArrowRight');
  assert.equal(await shared.getAttribute('aria-selected'), 'true');
  const reel = gallery.getByRole('link', { name: 'Open reel 2' });
  await reel.waitFor();
  assert.equal(await gallery.locator('.ig-chat-media-tile').count(), 2);
  assert.equal(await gallery.locator('img[src$="/aligned-right.gif"]').count(), 0);
  const reelURL = 'https://www.instagram.com/reel/Shared/';
  assert.equal(await reel.getAttribute('href'), reelURL);
  await page.context().route(reelURL, (route) => route.fulfill({ body: 'Reel fixture' }));
  const [opened] = await Promise.all([page.waitForEvent('popup'), reel.click()]);
  await opened.waitForURL(reelURL);
  await opened.close();
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(await gallery.locator('.ig-chat-media-preview').isVisible(), false);
  await links.click();
  assert.equal(await gallery.locator('.ig-chat-media-tile').count(), 1);
  await gallery.getByRole('button', { name: 'Open link 1' }).getByText('example.com').waitFor();
  await page.evaluate((html) => {
    history.pushState(null, '', '/direct/t/456/?details=1');
    document.getElementById('details-thread').innerHTML = html;
  }, `<div>${chatPhoto('new-chat')}</div>`);
  await gallery.locator('img[src$="/new-chat.gif"]').waitFor();
  assert.equal(await uploads.getAttribute('aria-selected'), 'true');
  assert.equal(await gallery.locator('img[src$="/aligned-right.gif"]').count(), 0);
  await page.locator('#chat-details').evaluate((sidebar) => sidebar.remove());
  await gallery.waitFor({ state: 'detached' });
  assert.equal(await page.getByRole('button', { name: 'Media gallery' }).count(), 0);
});

test('observes older media as the user scrolls and never moves the chat itself', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/direct/t/123/?history=1');
  const gallery = page.getByRole('region', { name: 'Shared media' });
  const thread = page.locator('#history-scroll');
  const position = () => thread.evaluate((element) => element.scrollTop);
  await gallery.getByText('No photos or videos in the loaded messages.').waitFor();
  const originalPosition = await position();
  await gallery.getByRole('tab', { name: 'Posts & Reels' }).click();
  await gallery.getByRole('tab', { name: 'Photos & videos' }).click();
  assert.equal(await position(), originalPosition);
  assert.equal(await page.getByRole('button', { name: 'Load earlier messages' }).count(), 0);

  await thread.evaluate((element) => { element.scrollTop = 0; });
  await thread.getByText('Earlier text message 0', { exact: true }).waitFor();
  await thread.evaluate((element) => { element.scrollTop = 0; });
  await gallery.locator('img[src$="/old-photo.gif"]').waitFor();
  await thread.evaluate((element) => { element.scrollTop = 0; });
  await thread.getByText('Oldest text message 0', { exact: true }).waitFor();
  assert.equal(await thread.locator('img[src$="/old-photo.gif"]').count(), 0);
  assert.equal(await gallery.locator('img[src$="/old-photo.gif"]').count(), 1);
  assert.equal(await gallery.locator('img[src$="/once.gif"]').count(), 0);

  const olderPosition = await position();
  await gallery.getByRole('button', { name: 'Open photo 1' }).click();
  await gallery.locator('.ig-chat-media-preview').getByRole('img', { name: 'Shared photo' }).waitFor();
  assert.equal(await page.getByRole('dialog').count(), 0);
  const back = gallery.getByRole('button', { name: 'Back to gallery' });
  assert.equal(await back.textContent(), '');
  await back.click();
  assert.equal(await position(), olderPosition);

  await page.evaluate(() => {
    history.pushState(null, '', '/direct/t/456/?history=1');
    document.querySelector('[role="grid"]').textContent = 'Different conversation';
  });
  await gallery.locator('img[src$="/old-photo.gif"]').waitFor({ state: 'detached' });
});

test('fetches older attachments for the current chat without moving the chat', { timeout: 20000 }, async (t) => {
  const { page, historyRequests } = await browserFixture(t);
  await page.goto(`https://www.instagram.com/direct/t/${remoteThreadID}/?remote=1`);
  const gallery = page.getByRole('region', { name: 'Shared media' });
  const scroller = page.locator('#history-scroll');
  const initial = await scroller.evaluate((node) => node.scrollTop);
  await gallery.locator('img[src$="/server-old-photo.gif"]').waitFor();
  assert.equal(await scroller.evaluate((node) => node.scrollTop), initial);
  assert.equal(await scroller.locator('img').count(), 2);
  assert.equal(await scroller.locator('img[src$="/server-old-photo.gif"]').count(), 0);
  assert.equal(await gallery.locator('.ig-chat-media-tile').count(), 4);
  assert.equal(await gallery.locator('img[src$="/keep-in-chat.gif"]').count(), 1);
  assert.equal(await gallery.locator('img[src$="/one-time.gif"], img[src$="/replay-only.gif"], img[src$="/expiring.gif"], img[src$="/other-thread.gif"]').count(), 0);
  assert.deepEqual(historyRequests.map(({ thread, cursor }) => [thread, cursor]), [
    ['session', null], [remoteThreadID, null], [remoteThreadFBID, olderCursor],
  ]);
  assert.equal(historyRequests.at(-1).first, 50);
  assert.ok(historyRequests.every(({ cookies }) => cookies?.includes('fixture_session=')));
  assert.deepEqual(historyRequests.slice(1).map(({ method, name, documentID, dtsg, lsd, viewer }) =>
    [method, name, documentID, dtsg, lsd, viewer]), [
    ['POST', 'IGDThreadDetailQuery', '37117700834487428', 'fixture-dtsg', 'fixture-lsd', '4567'],
    ['POST', 'IGDMessageListOffMsysQuery', '27502152406082940', 'fixture-dtsg', 'fixture-lsd', '4567'],
  ]);
  assert.equal(await page.getByRole('button', { name: 'Load earlier messages' }).count(), 0);

  await gallery.getByRole('button', { name: 'Open video 4' }).click();
  await gallery.locator('video[src$="/server-old-video.wav"]').waitFor();
  assert.equal(await scroller.evaluate((node) => node.scrollTop), initial);
  await gallery.getByRole('tab', { name: 'Posts & Reels' }).click();
  assert.equal(await gallery.getByRole('link', { name: /^Open reel/ }).count(), 3);
  const oldReel = gallery.getByRole('link', { name: 'Open reel 3' });
  assert.equal(await oldReel.getAttribute('href'), 'https://www.instagram.com/reel/AnOldReel/');
  assert.equal(await oldReel.locator('img').getAttribute('src'), `${cdnOrigin}/chat/server-reel.gif`);
  await gallery.getByRole('tab', { name: 'Links' }).click();
  await gallery.getByText('example.com').waitFor();
  assert.equal(historyRequests.length, 3);
  await page.locator('#chat-details').evaluate((details) => details.remove());
  await gallery.waitFor({ state: 'detached' });
  await page.evaluate(() => {
    const details = document.createElement('aside');
    details.id = 'chat-details';
    details.innerHTML = '<div>Details</div><div>Members</div>';
    document.querySelector('#history-scroll').closest('main').after(details);
  });
  await gallery.getByRole('tab', { name: 'Photos & videos' }).click();
  await gallery.locator('img[src$="/server-old-photo.gif"]').waitFor();
  assert.equal(historyRequests.length, 3);
  await page.evaluate(() => {
    history.pushState(null, '', '/direct/t/321/?remote=1');
    document.querySelector('[role="grid"]').textContent = 'Other conversation';
  });
  await gallery.locator('img[src$="/server-old-photo.gif"]').waitFor({ state: 'detached' });
});

test('restores local gallery URLs on reload and keeps accounts and expired CDN URLs separate', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  const thread = '12321';
  let live = true;
  await page.route('**/api/graphql', (route) => live ? route.fulfill({ json: remotePage(thread, [
    imageMessage('saved-photo'),
    slide('SlideMessageImageContent', {
      attachments: [{ attachment_cdn_url: `${cdnOrigin}/chat/expired-photo.gif?oe=60000000` }],
    }),
    reelMessage('SavedReel', 'saved-reel-thumbnail'),
  ]) }) : route.fulfill({ status: 403 }));
  await page.goto(`https://www.instagram.com/direct/t/${thread}/?history=1`);
  const gallery = page.getByRole('region', { name: 'Shared media' });
  await gallery.locator('img[src$="/saved-photo.gif"]').waitFor();
  await gallery.locator('img[src*="/expired-photo.gif?"]').waitFor();
  await page.waitForLoadState('networkidle');

  live = false;
  await page.reload();
  await gallery.getByText('Older media couldn’t be loaded.').waitFor();
  await gallery.locator('img[src$="/saved-photo.gif"]').waitFor();
  assert.equal(await gallery.locator('img[src*="/expired-photo.gif?"]').count(), 0);
  await gallery.getByRole('tab', { name: 'Posts & Reels' }).click();
  const reel = gallery.getByRole('link', { name: 'Open reel 1' });
  assert.equal(await reel.getAttribute('href'), 'https://www.instagram.com/reel/SavedReel/');
  assert.equal(await reel.locator('img').getAttribute('src'), `${cdnOrigin}/chat/saved-reel-thumbnail.gif`);

  await page.context().addCookies([{ name: 'ds_user_id', value: '97531', url: 'https://www.instagram.com/' }]);
  await page.reload();
  await gallery.getByText('Older media couldn’t be loaded.').waitFor();
  assert.equal(await gallery.locator('img[src$="/saved-photo.gif"]').count(), 0);
  await gallery.getByRole('tab', { name: 'Posts & Reels' }).click();
  assert.equal(await gallery.getByRole('link', { name: /^Open reel/ }).count(), 0);
});

test('keeps local attachments and stops on denied or unrelated history responses', { timeout: 20000 }, async (t) => {
  const { page, historyRequests } = await browserFixture(t);
  for (const thread of ['555', '666']) {
    await page.goto(`https://www.instagram.com/direct/t/${thread}/?details=1`);
    const gallery = page.getByRole('region', { name: 'Shared media' });
    await gallery.locator('img[src$="/aligned-right.gif"]').waitFor();
    await gallery.getByText('Older media couldn’t be loaded.').waitFor();
    await gallery.getByRole('tab', { name: 'Links' }).click();
    await gallery.getByRole('button', { name: 'Open link 1' }).waitFor();
    await gallery.getByRole('tab', { name: 'Photos & videos' }).click();
    assert.equal(await gallery.locator('img[src$="/other-chat.gif"]').count(), 0);
    assert.equal(await gallery.locator('.ig-chat-media-tile').count(), 2);
  }
  assert.deepEqual(historyRequests.map(({ thread }) => thread), ['555', '666']);
});

test('retries the failed history page and skips completed history on the next visit', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  const thread = '8091';
  const requested = [];
  let fail = true;
  let revisiting = false;
  await page.route('**/api/graphql', (route) => {
    const { thread_fbid, after } = JSON.parse(new URLSearchParams(route.request().postData()).get('variables'));
    requested.push(thread_fbid ? 'newest' : after);
    if (thread_fbid) {
      const recent = imageMessage('retry-recent', { id: 'mid.$recent' });
      const items = revisiting ? [imageMessage('retry-new', { id: 'mid.$new' }), recent] : [recent];
      return route.fulfill({ json: remotePage(thread, items, { cursor: 'after-recent' }) });
    }
    if (after === 'after-recent') {
      return route.fulfill({ json: remotePage(null, [imageMessage('retry-middle', { id: 'mid.$middle' })],
        { fbid: thread, cursor: 'after-middle', paginated: true }) });
    }
    if (fail) {
      fail = false;
      return route.fulfill({ status: 503 });
    }
    return route.fulfill({ json: remotePage(null, [imageMessage('retry-oldest', { id: 'mid.$oldest' })],
      { fbid: thread, paginated: true }) });
  });
  await page.goto(`https://www.instagram.com/direct/t/${thread}/?history=1`);
  const gallery = page.getByRole('region', { name: 'Shared media' });
  const transcript = page.locator('#history-scroll');
  const position = await transcript.evaluate((element) => element.scrollTop);
  const retry = gallery.getByRole('button', { name: 'Retry', exact: true });
  await retry.waitFor();
  assert.equal(await gallery.locator('img[src$="/retry-middle.gif"]').count(), 1);
  assert.deepEqual(requested, ['newest', 'after-recent', 'after-middle']);
  await retry.click();
  await gallery.locator('img[src$="/retry-oldest.gif"]').waitFor();
  await retry.waitFor({ state: 'hidden' });
  assert.equal(await transcript.evaluate((element) => element.scrollTop), position);
  assert.deepEqual(requested, ['newest', 'after-recent', 'after-middle', 'after-middle']);
  await page.waitForLoadState('networkidle');

  revisiting = true;
  requested.length = 0;
  await page.reload();
  await gallery.locator('img[src$="/retry-new.gif"]').waitFor();
  await gallery.locator('img[src$="/retry-oldest.gif"]').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(requested, ['newest']);
});

test('continues a partial scan from the saved position after a reload', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  const thread = '8092';
  let revisiting = false;
  const requested = [];
  await page.route('**/api/graphql', (route) => {
    const { thread_fbid, after, older_than_message_id: anchor } =
      JSON.parse(new URLSearchParams(route.request().postData()).get('variables'));
    requested.push(thread_fbid ? 'newest' : after ?? anchor);
    if (thread_fbid) {
      return route.fulfill({ json: remotePage(thread, [imageMessage('checkpoint-recent', { id: 'mid.$recent' })],
        { cursor: 'after-recent' }) });
    }
    if (after === 'after-recent') {
      return route.fulfill({ json: remotePage(null, [imageMessage('checkpoint-middle', { id: 'mid.$middle' })],
        { fbid: thread, cursor: 'after-middle', paginated: true }) });
    }
    if (!revisiting) return route.fulfill({ status: 503 });
    return route.fulfill({ json: remotePage(null, [imageMessage('checkpoint-oldest', { id: 'mid.$oldest' })],
      { fbid: thread, paginated: true }) });
  });
  await page.goto(`https://www.instagram.com/direct/t/${thread}/?history=1`);
  const gallery = page.getByRole('region', { name: 'Shared media' });
  await gallery.getByRole('button', { name: 'Retry', exact: true }).waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(requested, ['newest', 'after-recent', 'after-middle']);

  revisiting = true;
  requested.length = 0;
  await page.reload();
  await gallery.locator('img[src$="/checkpoint-oldest.gif"]').waitFor();
  assert.equal(await gallery.locator('img[src$="/checkpoint-middle.gif"]').count(), 1);
  assert.deepEqual(requested, ['newest', 'mid.$middle']);
});

test('shows a spinner and continues with smaller pages if Instagram rejects a larger request', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  const firstPhoto = 'mid.$first-photo';
  const oldestText = 'mid.$older-text';
  const offerOlderPage = Promise.withResolvers();
  const initialSizes = [];
  const cursors = [];
  t.after(() => offerOlderPage.resolve());
  await page.route('**/api/graphql', async (route) => {
    const { thread_fbid, after, older_than_message_id, first, __relay_internal__pv__IGDInitialMessagePageCountrelayprovider: pageSize } =
      JSON.parse(new URLSearchParams(route.request().postData()).get('variables'));
    if (thread_fbid === remoteThreadID) {
      initialSizes.push(pageSize);
      if (pageSize === 50) return route.fulfill({ status: 400 });
      const firstPage = remotePage(remoteThreadID, [imageMessage('single-recent', { id: firstPhoto })],
        { fbid: remoteThreadFBID, cursor: olderCursor });
      return route.fulfill({ json: firstPage });
    }
    cursors.push([after, older_than_message_id, first]);
    if (first === 50) return route.fulfill({ status: 400 });
    if (after === olderCursor) {
      await offerOlderPage.promise;
      const textOnly = slide('SlideMessageText', { text_body: 'An earlier message' }, { id: oldestText });
      return route.fulfill({ json: remotePage(null, [textOnly],
        { fbid: remoteThreadFBID, cursor: olderCursor, paginated: true }) });
    }
    return route.fulfill({ json: remotePage(null, [imageMessage('earlier-photo')],
      { fbid: remoteThreadFBID, paginated: true }) });
  });
  await page.goto(`https://www.instagram.com/direct/t/${remoteThreadID}/?remote=1`);
  const gallery = page.getByRole('region', { name: 'Shared media' });
  const transcript = page.locator('#history-scroll');
  const position = await transcript.evaluate((list) => list.scrollTop);
  const recentThumbnail = await gallery.locator('img[src$="/single-recent.gif"]').elementHandle();
  const spinner = gallery.getByRole('status', { name: 'Loading older media' });
  await spinner.waitFor();
  assert.equal(await spinner.textContent(), '');
  assert.equal(await spinner.evaluate((node) => getComputedStyle(node, '::before').animationName), 'ig-chat-media-spin');
  assert.equal(await gallery.locator('.ig-chat-media-tile').count(), 1);
  offerOlderPage.resolve();
  await gallery.locator('img[src$="/earlier-photo.gif"]').waitFor();
  assert.equal(await recentThumbnail.evaluate((node) => node.isConnected), true);
  await spinner.waitFor({ state: 'hidden' });
  assert.equal(await gallery.getByRole('status').count(), 0);
  assert.deepEqual(initialSizes, [50, 20]);
  assert.deepEqual(cursors, [[olderCursor, null, 50], [olderCursor, null, 20], [null, oldestText, 20]]);
  assert.equal(await transcript.evaluate((list) => list.scrollTop), position);
});

test('starts a bounded history scan before Details opens and uses photo thumbnails', { timeout: 20000 }, async (t) => {
  const { page, downloads } = await browserFixture(t);
  const requests = [];
  const prefetched = Promise.withResolvers();
  const finishHistory = Promise.withResolvers();
  t.after(() => finishHistory.resolve());
  await page.route('**/api/graphql', async (route) => {
    const { thread_fbid, id, after } = JSON.parse(new URLSearchParams(route.request().postData()).get('variables'));
    requests.push({ thread: thread_fbid ?? id, after });
    const items = after === 'warm2' ? [warmPhoto('warm-older')] : [];
    const cursor = ({ warm1: 'warm2', warm2: 'warm3' })[after];
    if (after === 'warm3') await finishHistory.promise;
    await route.fulfill({ json: remotePage(null, items, { fbid: warmThreadFBID, cursor, paginated: true }) });
    if (after === 'warm2') prefetched.resolve();
  });
  await page.goto(`https://www.instagram.com/direct/t/${warmThreadID}/?warm=1`);
  const gallery = page.getByRole('region', { name: 'Shared media' });
  const transcript = page.locator('#history-scroll');
  const initialPosition = await transcript.evaluate((element) => element.scrollTop);
  await prefetched.promise;
  await page.waitForLoadState('networkidle');
  assert.equal(await gallery.count(), 0);
  assert.deepEqual(requests, [{ thread: warmThreadFBID, after: 'warm1' }, { thread: warmThreadFBID, after: 'warm2' }]);
  assert.deepEqual(downloads, []);

  await page.locator('#chat-details').evaluate((details) => { details.hidden = false; });
  await gallery.locator('img[src$="/warm-older-thumb.gif"]').waitFor();
  assert.equal(await gallery.locator('img[src$="/warm-recent-thumb.gif"]').count(), 1);
  assert.equal(await gallery.locator('img[src$="/unrelated-preload.gif"]').count(), 0);
  assert.equal(await gallery.locator('img[src$="/warm-older-thumb.gif"]').getAttribute('loading'), 'eager');
  assert.ok(!downloads.includes('/chat/warm-older.gif'));
  await gallery.getByRole('button', { name: 'Open photo 2' }).click();
  await gallery.locator('.ig-chat-media-preview img[src$="/warm-older.gif"]').waitFor();
  assert.equal(await transcript.evaluate((element) => element.scrollTop), initialPosition);
  finishHistory.resolve();
});

test('discards an outstanding history response when the open conversation changes', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  const sent = Promise.withResolvers();
  const respond = Promise.withResolvers();
  const complete = Promise.withResolvers();
  await page.route('**/api/graphql', async (route) => {
    const { thread_fbid } = JSON.parse(new URLSearchParams(route.request().postData()).get('variables'));
    if (thread_fbid !== '987') return route.fallback();
    sent.resolve();
    await respond.promise;
    try {
      await route.fulfill({ json: remotePage('987', [imageMessage('late-other-chat')]) });
    } catch {
      // The browser may already have canceled the request when the chat changed.
    } finally {
      complete.resolve();
    }
  });
  t.after(() => respond.resolve());
  await page.goto('https://www.instagram.com/direct/t/987/?remote=1');
  await sent.promise;
  const gallery = page.getByRole('region', { name: 'Shared media' });
  await gallery.getByRole('status', { name: 'Loading older media' }).waitFor();
  await page.evaluate(() => {
    history.pushState(null, '', '/direct/t/321/?remote=1');
    document.querySelector('[role="grid"]').textContent = 'New conversation';
  });
  respond.resolve();
  await complete.promise;
  await gallery.getByText('No photos or videos in the loaded messages.').waitFor();
  assert.equal(await gallery.locator('img[src$="/late-other-chat.gif"]').count(), 0);
});

test('keeps speakers at the photo corner and hides them before the bottom navigation', { timeout: 20000 }, async (t) => {
  const { page } = await browserFixture(t);
  await page.goto('https://www.instagram.com/?footer=1');
  const first = page.locator('#post-B [data-over-photo] button');
  const second = page.locator('#post-C [data-over-photo] button');
  await first.waitFor();
  await second.waitFor({ state: 'attached' });
  assert.equal(await second.isVisible(), false);

  const alignWithNav = (gap) => page.evaluate((clearance) => {
    const photo = document.querySelector('#post-C img').getBoundingClientRect();
    const nav = document.querySelector('nav').getBoundingClientRect();
    window.scrollBy(0, photo.bottom - 12 - nav.top + clearance);
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, gap);
  await alignWithNav(-4);
  assert.equal(await second.isVisible(), false);
  await alignWithNav(3);
  assert.equal(await second.isVisible(), false);
  await alignWithNav(12);
  await second.waitFor();
  const button = await second.boundingBox();
  const photo = await page.getByAltText('Photo C').boundingBox();
  const navigation = await page.locator('nav').boundingBox();
  assert.ok(Math.abs(photo.y + photo.height - button.y - button.height - 12) <= 1);
  assert.ok(Math.abs(photo.x + photo.width - button.x - button.width - 12) <= 1);
  assert.ok(button.y + button.height <= navigation.y - 11);

  await alignWithNav(3);
  assert.equal(await second.isVisible(), true);
  await alignWithNav(1);
  assert.equal(await second.isVisible(), false);
  await alignWithNav(3);
  assert.equal(await second.isVisible(), false);
  await alignWithNav(12);
  await second.waitFor();
  await second.evaluate((speaker) => {
    const bounds = speaker.getBoundingClientRect();
    const overlay = document.createElement('div');
    overlay.id = 'floating-dock-edge';
    overlay.style.cssText = `position:fixed;z-index:9;left:${bounds.left}px;top:${bounds.bottom - 6}px;width:48px;height:8px`;
    document.body.append(overlay);
  });
  await second.waitFor({ state: 'hidden' });
  await page.locator('#floating-dock-edge').evaluate((overlay) => overlay.remove());
  await second.waitFor();
});
