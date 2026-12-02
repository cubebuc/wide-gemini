# Wide Gemini

Chrome/Firefox extension for `gemini.google.com`.

## Features

- Chat width: 40–100%.
- Alignment: left, center, right.
- Optional matching input-box width.
- Live settings sync between popup and open tabs.
- Natural-width tables with horizontal scrolling.
- Chrome and Firefox desktop; Firefox Android.
- Full-width fallback at ≤768px.

## Install

### Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. **Load unpacked** → select `dist/extension` or the repository root.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** → select `manifest.json`.

## Technical

- Manifest V3.
- `src/shared.js` — settings normalization, storage wrapper, CSS generator.
- `src/content.js` — injects and updates one `<style>` element.
- `src/popup.html`, `src/popup.css`, `src/popup.js` — settings UI.
- `manifest.json` — permissions: `storage`; host: `https://gemini.google.com/*`.
- No background script, network requests, analytics, or remote code.
- Settings: `chrome.storage.sync` / `browser.storage.sync`.
- Targets: `#chat-history`, `.conversation-container`, markdown text blocks,
  `.input-area-container`, `.table-content`.

## Development

```bash
npm install
npm run setup:test   # Playwright Chromium for browser tests
npm run test:unit    # settings + manifest
npm run test:e2e     # browser layout test
npm run test:real    # saved Gemini captures
npm run lint:firefox # Mozilla validation
npm run build        # dist/extension + dist/wide-gemini-1.0.0.zip
```

## Structure

```text
manifest.json
icons/
src/
test/
scripts/package.js
```

## License

MIT
