# Offcrop for Instagram

Offcrop brings features from the Instagram mobile app to desktop Firefox and Chrome. The first release adds music on photos and carousels and a gallery for shared chat media. More app features are planned.

Vibe-coded with Codex.

## Post music

The post nearest the center of the screen plays with sound when it has an attached track. If the browser blocks audible autoplay, click once on the Instagram page or use the speaker button. The button also pauses or resumes the current clip. Playback uses Instagram’s stream and the creator’s start time and clip length when supplied.

## Media gallery

Open a conversation’s **Details** sidebar to browse **Photos & videos**, **Posts & Reels**, and **Links** below the conversation settings. The extension starts loading up to three message pages when you enter a chat in the active tab, and continues looking for media when you open Details. It reuses the first page when Instagram has already embedded it in the page. Scroll within the gallery to load more. Reels with links open directly in a new tab. Photos and videos open in the sidebar, where the back arrow returns to the gallery.

The gallery saves the links, thumbnail URLs, and history position in the extension’s local storage, separately for each Instagram account and chat. When the latest messages overlap the previous scan and the cached media URLs are still usable, the gallery can skip the pages already scanned. The cache keeps up to 240 items per chat for up to seven days since the chat was last updated in the cache. Media files stay on Instagram’s servers. Expired Instagram media URLs need a fresh history response. Private windows use a memory-only gallery. If older history fails to load, **Retry** continues from the failed page with the media already found still visible.

## Install in Firefox

Use Firefox 142 or later.

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `extension/manifest.json`.
3. Refresh your signed-in Instagram tab and open a photo post or carousel with music.

The temporary add-on lasts until you restart Firefox. To install it across restarts in standard Firefox, use a Mozilla-signed build. See [Mozilla’s signing guide](https://extensionworkshop.com/documentation/publish/signing-and-distributing-your-add-on/).

## Install in Chrome

Use Chrome 126 or later.

1. Open `chrome://extensions`.
2. Enable **Developer mode** and click **Load unpacked**.
3. Select this project’s `extension` folder.
4. Refresh your signed-in Instagram tab, and open a photo post or carousel with music.

The extension has no build step. It reads media details from Instagram using your existing web session and plays the provided stream from Meta’s CDN. Music needs to be available to your Instagram account and region. The media details endpoint is part of Instagram’s web client and may change.

## Run the tests

With Node.js and Chromium installed, run `npm ci` and `npm test`. To use a custom Chromium binary, set `CHROMIUM_BIN`. The tests load the unpacked extension in an isolated browser with a simulated Instagram feed and a generated audio track.

## Privacy

Offcrop sends requests to Instagram and loads media from Meta's delivery networks. It uses your existing Instagram sign-in and caches gallery metadata in the browser. It has no analytics or developer-operated server. Read the [privacy policy](release/privacy.html) for what is stored and how long the cache is used.

## Prepare a store release

Check out the tag that matches the store version you want to inspect. Run `npm run package:release` with `zip` installed to build the Chrome and Firefox ZIPs under `dist/`. See the [release checklist](release/README.md) for validation, listing assets, and submission details.

The source is available for inspection. All rights reserved.
