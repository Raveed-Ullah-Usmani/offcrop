import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const source = fileURLToPath(new URL('../extension/', import.meta.url));
const output = fileURLToPath(new URL('../release/artwork/', import.meta.url));
const extension = resolve(process.env.EXTENSION_DIR ?? source);
const viewport = { width: 1280, height: 800 };
const instagram = 'https://www.instagram.com';
const cdn = 'https://media.cdninstagram.com';
const icon = `data:image/png;base64,${(await readFile(resolve(source, 'icons/offcrop-128.png'))).toString('base64')}`;

const style = `<style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.45 system-ui, sans-serif; color: #e9e9f0; background: #10121b; }
  a { color: inherit; text-decoration: none; }
  .intro { padding: 46px 44px 38px; }
  .brand { display: flex; align-items: center; font-size: 20px; font-weight: 700; }
  .brand img { width: 44px; height: 44px; margin-left: -7px; }
  h1 { margin: 26px 0 8px; font-size: 43px; line-height: 1.05; letter-spacing: -.05em; max-width: 9em; }
  .intro p, .caption { color: #b5b7c8; }
  .workspace { display: grid; grid-template-columns: 340px 1fr; max-width: 1200px; margin: 44px auto; align-items: center; }
  article, .chat { background: #1b1e2b; border: 1px solid #353849; border-radius: 20px; overflow: hidden; }
  article { width: 720px; margin: 0 auto; }
  article header { display: flex; align-items: flex-start; position: absolute; z-index: 2; top: 18px; left: 18px; gap: 10px; }
  article { position: relative; }
  .avatar { display: block; width: 35px; height: 35px; border-radius: 50%; object-fit: cover; }
  .author { font-weight: 700; text-shadow: 0 1px 4px #000; }
  .suggestion { color: #dad7e6; font-size: 12px; }
  .post { display: block; width: 100%; height: 520px; object-fit: cover; }
  .caption { padding: 10px 18px; font-size: 14px; }
  .chat { display: grid; grid-template-columns: 1fr 390px; width: 1200px; min-height: 440px; margin: 0 auto; }
  .chat-intro { max-width: 1200px; margin: 18px auto 0; padding: 4px 0 14px; }
  .chat-intro h1 { max-width: none; margin: 6px 0; }
  .chat-intro p { margin: 0; }
  .transcript { padding: 24px; display: flex; flex-direction: column; gap: 13px; }
  .conversation { font-weight: 700; font-size: 19px; }
  .bubble { border-radius: 12px; padding: 8px 14px; background: #36384b; align-self: flex-start; }
  .bubble.reply { align-self: flex-end; color: #151627; background: #b5a0ff; }
  .chat-images img { width: 158px; height: 104px; object-fit: cover; border-radius: 10px; margin-right: 8px; }
  aside { border-left: 1px solid #353849; padding: 10px 13px; }
  h2 { margin: 8px 4px 10px; font-size: 19px; }
  aside .setting { color: #b5b7c8; padding: 5px 4px; }
</style>`;

function document(body) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">${style}<title>Offcrop preview</title>${body}</html>`;
}

function brand() {
  return `<div class="brand"><img src="${icon}" alt="">Offcrop</div>`;
}

const post = document(`<main class="workspace"><div class="intro">${brand()}<h1>Hear the post’s music</h1>
  <p>Music credits and playback controls on photos and carousels.</p></div><article>
  <header><a href="/studio.field/" aria-label="Studio Field profile"><img class="avatar" src="${cdn}/dawn.png" alt=""></a>
  <div><a href="/studio.field/" class="author">studio.field</a>
  <div style="height:0;overflow:hidden;pointer-events:none;visibility:hidden"><div>Suggested for you</div>
  <div><a href="/explore/locations/1/field-studio/">Field Studio</a></div></div>
  <div class="suggestion">Suggested for you</div></div></header>
  <img class="post" src="${cdn}/dusk.png" alt="Illustration of distant hills at dusk">
  <div class="caption">From the field collection · <a href="/p/B/"><time>Today</time></a></div>
  </article></main>`);

const chat = document(`<main><div class="intro chat-intro">${brand()}<h1>Find what you shared</h1>
  <p>Photos, videos, posts, Reels, and links inside chat Details.</p></div>
  <div class="chat"><div class="transcript"><div class="conversation">Weekend studio</div>
    <div role="log" style="height:276px;overflow:auto;display:flex;flex-direction:column;gap:14px">
      <div role="row" class="bubble">Here are the field studies.</div>
      <div class="chat-images" role="row">${['dawn', 'dusk', 'noon'].map((image) => `<img src="${cdn}/${image}.png" alt="Shared photo">`).join('')}</div>
      <div role="row" class="bubble reply">The dusk palette is my favorite.</div>
    </div><div contenteditable="true" aria-label="Message">Message…</div>
  </div><aside><h2>Details</h2><div class="setting">Members</div><div class="setting">Mute messages</div></aside></div></main>`);

// Illustrations keep private accounts, real DMs and third-party media out of the store assets.
async function illustrations(page) {
  return page.evaluate(() => {
    const palettes = {
      dawn: ['#141939', '#ff797c', '#794b82', '#4b3a71', '#322a5a'],
      dusk: ['#111b3a', '#8f62a8', '#584585', '#36345d', '#262446'],
      noon: ['#345577', '#efbb83', '#648d91', '#3c6a73', '#2b4a59'],
    };
    return Object.fromEntries(Object.entries(palettes).map(([name, colors]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      const sky = ctx.createLinearGradient(0, 0, 0, 610);
      sky.addColorStop(0, colors[0]);
      sky.addColorStop(1, colors[1]);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 1000, 720);
      ctx.fillStyle = '#ffe4bc';
      ctx.beginPath();
      ctx.arc(710, 251, 67, 0, Math.PI * 2);
      ctx.fill();
      colors.slice(2).forEach((color, index) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, 720);
        for (let x = 0; x <= 1000; x += 10) {
          const y = 405 + index * 94 + Math.sin(x / (112 - index * 14) + index * 2.2) * (77 - index * 11)
            + Math.cos(x / 45 + index * 2) * 14;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(1000, 720);
        ctx.fill();
      });
      return [name, canvas.toDataURL('image/png').split(',')[1]];
    }));
  });
}

const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium', viewport,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
    '--autoplay-policy=document-user-activation-required'],
});
try {
  await mkdir(output, { recursive: true });
  const [page] = context.pages();
  const images = await illustrations(page);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === cdn && url.pathname.endsWith('.png')) {
      const image = images[url.pathname.slice(1, -4)];
      return image ? route.fulfill({ contentType: 'image/png', body: Buffer.from(image, 'base64') }) : route.abort();
    }
    if (url.origin !== instagram) return route.abort();
    if (url.pathname === '/api/v1/media/1/info/') return route.fulfill({ json: { items: [{
      code: 'B', media_type: 1, music_metadata: { music_info: {
        music_asset_info: { title: 'Field Notes', display_artist: 'Studio Field', progressive_download_url: `${cdn}/field-notes.wav` },
        music_consumption_info: { audio_asset_start_time_in_ms: 0, overlap_duration_in_ms: 15000 },
      } },
    }] } });
    if (url.pathname === '/direct/t/preview/') return route.fulfill({ contentType: 'text/html', body: chat });
    if (url.pathname === '/p/B/') return route.fulfill({ contentType: 'text/html', body: post });
    return route.abort();
  });
  await page.goto(`${instagram}/p/B/`);
  await page.locator('[data-offcrop-cycle-credit] .post-music-byline').evaluate((byline) => {
    const animation = byline.getAnimations()[0];
    animation.pause();
    animation.currentTime = animation.effect.getComputedTiming().duration * .75;
  });
  await page.screenshot({ path: resolve(output, 'post-music.png') });
  await page.goto(`${instagram}/direct/t/preview/`);
  await page.getByRole('region', { name: 'Shared media' }).getByRole('button', { name: 'Open photo 3' }).waitFor();
  await page.evaluate(() => Promise.all(Array.from(document.images, (image) => image.decode())));
  await page.screenshot({ path: resolve(output, 'chat-media.png') });

  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<style>
    body { margin: 0; padding: 30px 33px; background: linear-gradient(125deg, #15182a, #29223e); color: #f5f2ff; font: 15px system-ui, sans-serif; }
    .brand { display: flex; align-items: center; font-weight: 700; } img { width: 46px; }
    h1 { font-size: 43px; line-height: 1; letter-spacing: -.055em; margin: 13px 0; max-width: 8em; }
    p { color: #c2bdd3; margin: 0; } b { color: #a9f4cb; }
  </style>${brand()}<h1>More Instagram on the web</h1><p><b>Post music</b> and <b>shared chat media</b></p>`);
  await page.screenshot({ path: resolve(output, 'chrome-promo.png') });
} finally {
  await context.close();
}
