# Wide Gemini

A small Chrome/Firefox extension that gives Gemini's conversation column more
room. Gemini normally caps message text at roughly 700 px, even on a wide
screen. Wide Gemini removes that cap, lets you choose the content width, and
moves the whole conversation column left, center, or right.

## Features

- **Width from 40% to 100%** of the available chat pane.
- **Left / center / right alignment** for the conversation column.
- **Matches the input box** to the chosen width (can be turned off).
- **Live updates** — no page reload needed.
- **Enable/disable toggle** and one-click reset to defaults.
- **Wide tables keep their natural width and stay horizontally scrollable**;
  only their visible scroll area is aligned with the rest of the response.
- **Mobile-safe** — on screens 768 px or narrower, the chat stays full-width
  so the mobile layout is not squeezed.
- Works in **Chrome and Firefox**, with light/dark popup themes.
- Settings are stored with `chrome.storage.sync` / `browser.storage.sync`.

## Install

### Chrome / Edge / Chromium

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this project folder (or the generated `dist/extension` folder).
5. Open <https://gemini.google.com/app> and click the Wide Gemini toolbar
   icon to configure it.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Choose `manifest.json` from this folder (or from `dist/extension`).
4. Open Gemini and click the toolbar icon.

For a permanent Firefox install, the add-on needs to be signed through
[addons.mozilla.org](https://addons.mozilla.org/). The `npm run build` command
creates `dist/wide-gemini-1.0.0.zip` for that purpose. Firefox 121+ is
required.

Firefox for Android supports the extension's APIs and shows the settings
popup under the browser's **Add-ons** menu. Official Chrome for Android does
not support extensions at all.

## Usage

Click the toolbar icon, then:

- Drag **Content width** from 40% to 100%.
- Pick **Left**, **Center**, or **Right** for the conversation column.
- Turn off **Resize the input box to match** if you want to keep Gemini's
  original composer width.
- Use the switch in the header to pause the extension entirely.

Changes are saved automatically and applied to every open Gemini tab.

## How it works

The content script runs at `document_start` on `https://gemini.google.com/*`,
reads the saved settings, and injects one `<style>` element. Gemini is a
single-page app, so the styling is CSS-only and survives navigation. The popup
writes to extension storage; the content script listens for storage changes and
updates the stylesheet immediately.

The stylesheet targets Gemini's actual current structure:

- `#chat-history` / `infinite-scroller.chat-history` — release the chat pane.
- `.conversation-container` — set the chosen width, margins, and alignment.
- `.markdown`, `.model-response-text`, and markdown child blocks — remove
  Gemini's 708 px content caps.
- `.input-area-container` — optionally match the composer to the content width.
- `.table-content` / `.table-footer` — align the table's visible scroll area
  with the response while preserving natural table widths and horizontal
  scrolling.

Gemini changes its DOM occasionally. If a future redesign stops the extension
from applying, update the selectors in `src/shared.js` (`buildCss`).

## Development

```bash
npm install
npm run setup:test   # downloads Playwright's Chromium for extension tests
npm test             # unit, manifest, and end-to-end tests
npm run test:real    # optional: tests against saved Gemini HTML captures
npm run lint:firefox # Mozilla add-on validation
npm run build        # clean dist/extension folder and one shareable zip
```

The end-to-end test loads the real extension in Chromium, changes the slider
and alignment in the popup, and measures the actual layout. The optional
`test:real` suite uses any `*Google Gemini*.html` captures in the project root
as local fixtures; scripts and external requests are stripped. Those captures
can contain personal chat data, so they are ignored by git and are never copied
into `dist`.

### Project layout

```
manifest.json       Manifest V3 (Chrome + Firefox keys)
src/shared.js       Settings normalization, storage wrapper, CSS generator
src/content.js      Injects/updates the generated <style> element
src/popup.html      Toolbar popup markup
src/popup.css       Popup styling (light/dark)
src/popup.js        Popup behavior and storage sync
icons/              Extension icons
test/               Unit, manifest, mock-page, and real-capture tests
scripts/package.js  Clean build/zip for Chrome and Firefox
```
