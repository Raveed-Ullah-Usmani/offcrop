# Offcrop for Instagram release 0.1.0

## Submission files

- `dist/0.1.0/offcrop-0.1.0-chrome.zip` for the Chrome Web Store.
- `dist/0.1.0/offcrop-0.1.0-firefox.zip` for Firefox Add-ons.
- [Store copy and review notes](store-listing.md) for both submission forms.
- [Privacy policy](privacy.html) ready to host at a public HTTPS URL.
- [Store artwork](artwork/) with two 1280×800 screenshots from the running extension on sample pages, and a 440×280 Chrome promo tile. The 128×128 store icon is at `extension/icons/offcrop-128.png`.

## Build and verify

Run `npm ci`, `npm test`, and `npm run package:release`. The packager needs `zip`. For an unpacked archive, run `EXTENSION_DIR=/absolute/path/to/extracted/chrome-package npm test`. Run `web-ext lint --source-dir /absolute/path/to/extracted/firefox-package` on the Firefox archive's contents. The ZIPs contain the readable runtime source.

To regenerate the screenshots and promo tile, run `node scripts/capture-store-artwork.mjs`. Set `EXTENSION_DIR` to an extracted Chrome package to capture the submitted build. The capture routes use sample content and do not contact a live Instagram account.

The release passed 19 Chromium tests against the extracted Chrome ZIP. The Firefox ZIP passed `web-ext lint` with no warnings and was installed temporarily in Firefox 155. The Firefox smoke check played a sample track and opened a sample attachment gallery. These checks use controlled Instagram fixtures. Store approval and live Instagram behavior depend on the current service and account.

## Submit

1. Host `privacy.html` at a public HTTPS URL and link it from the submissions. Use a support address you monitor.
2. In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole), create a listing and upload the Chrome ZIP. Complete the Store listing, Privacy, and Distribution sections. Chrome requires a registered developer account with 2-Step Verification. Use unlisted visibility if you want a link-only test release. [Chrome publishing guide](https://developer.chrome.com/docs/webstore/publish/)
3. In the [Firefox Add-ons Developer Hub](https://addons.mozilla.org/developers/), submit the Firefox ZIP and select **On this site** for a public listing or **On your own** for a signed build you distribute yourself. Choose desktop Firefox. [Firefox submission guide](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)
4. If a reviewer needs an account, provide a dedicated test account with sample media via the store's private reviewer notes. Use the music and gallery steps in the listing copy.
