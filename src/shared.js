/**
 * Shared settings + CSS generation for Wide Gemini.
 *
 * Loaded as a classic content script and as a regular <script> in the popup,
 * so it deliberately avoids ES modules. The UMD footer also lets Node tests
 * require this file directly.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.WideGemini = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const WIDTH_MIN = 40;
  const WIDTH_MAX = 100;

  const DEFAULTS = Object.freeze({
    enabled: true,
    width: 85,
    alignment: "center", // "left" | "center" | "right"
    resizeInput: true,
  });

  const ALIGNMENTS = Object.freeze({
    left: { marginLeft: "0", marginRight: "auto", alignSelf: "flex-start" },
    center: { marginLeft: "auto", marginRight: "auto", alignSelf: "center" },
    right: { marginLeft: "auto", marginRight: "0", alignSelf: "flex-end" },
  });

  /** Chrome exposes `chrome`, Firefox exposes promise-based `browser`. */
  function browserApi() {
    if (typeof globalThis.browser !== "undefined" && globalThis.browser) {
      return globalThis.browser;
    }
    if (typeof globalThis.chrome !== "undefined" && globalThis.chrome) {
      return globalThis.chrome;
    }
    throw new Error("No extension API available");
  }

  function clampWidth(value) {
    const parsed =
      typeof value === "number" ? value : Number.parseFloat(String(value));
    if (!Number.isFinite(parsed)) return DEFAULTS.width;
    return Math.min(WIDTH_MAX, Math.max(WIDTH_MIN, Math.round(parsed)));
  }

  function asBoolean(value, fallback) {
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return fallback;
  }

  /**
   * Turn anything read from storage into a safe, complete settings object.
   */
  function normalizeSettings(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    return {
      enabled: asBoolean(input.enabled, DEFAULTS.enabled),
      width: clampWidth(input.width),
      alignment: Object.prototype.hasOwnProperty.call(
        ALIGNMENTS,
        input.alignment,
      )
        ? input.alignment
        : DEFAULTS.alignment,
      resizeInput: asBoolean(input.resizeInput, DEFAULTS.resizeInput),
    };
  }

  async function loadSettings() {
    const stored = await browserApi().storage.sync.get(DEFAULTS);
    return normalizeSettings(stored);
  }

  async function saveSettings(settings) {
    const normalized = normalizeSettings(settings);
    await browserApi().storage.sync.set(normalized);
    return normalized;
  }

  /**
   * Build the stylesheet. The extension only ever needs to override widths,
   * margins and inner max-widths; colors and layout remain Gemini's own.
   */
  function buildCss(rawSettings) {
    const settings = normalizeSettings(rawSettings);
    if (!settings.enabled) return "";

    const align = ALIGNMENTS[settings.alignment];
    const width = `${settings.width}%`;

    const inputRules = settings.resizeInput
      ? `
/* Keep the composer aligned with the conversation. */
.input-area-container,
.initial-input-area-container {
  width: var(--wg-width) !important;
  max-width: var(--wg-width) !important;
  margin-left: var(--wg-margin-left) !important;
  margin-right: var(--wg-margin-right) !important;
  box-sizing: border-box !important;
}
`
      : "";

    return `/* Wide Gemini - generated styles */
:root {
  --wg-width: ${width};
  --wg-margin-left: ${align.marginLeft};
  --wg-margin-right: ${align.marginRight};
  --wg-align-self: ${align.alignSelf};
  /* Gemini uses these variables for generated images and some content. */
  --bard-chat-window-content-width-default: 100%;
  --bard-chat-window-max-width-default: 100%;
}

/* Let the chat pane use all of the space available next to the sidebar. */
chat-window,
chat-window-content,
#chat-history,
#chat-history > infinite-scroller,
infinite-scroller.chat-history,
.sfc-main-content,
mat-sidenav-content {
  max-width: none !important;
  min-width: 0 !important;
}

#chat-history,
#chat-history > infinite-scroller,
chat-window-content #chat-history infinite-scroller.chat-history,
infinite-scroller.chat-history {
  width: 100% !important;
  box-sizing: border-box !important;
}

/* The conversation column: width and alignment come from the popup. */
#chat-history .conversation-container,
chat-window-content .conversation-container,
chat-window .conversation-container,
.conversation-container {
  width: var(--wg-width) !important;
  max-width: var(--wg-width) !important;
  min-width: 0 !important;
  margin-left: var(--wg-margin-left) !important;
  margin-right: var(--wg-margin-right) !important;
  align-self: var(--wg-align-self) !important;
  box-sizing: border-box !important;
  --bard-chat-window-content-width-default: 100%;
  --bard-chat-window-max-width-default: 100%;
}

/* Gemini caps several nested message elements; keep them inside the column. */
.conversation-container :is(
  .response-container,
  .response-container-content,
  .response-container-header,
  .response-container-footer,
  .response-footer,
  .thinking-overlay,
  .model-response,
  .model-response-content,
  .model-response-text,
  .single-draft-response-container,
  .query-content,
  .query-text,
  .markdown,
  .md-content,
  model-response-disclaimers,
  .bot-name,
  user-notice,
  .imported-chat-label,
  in-place-response-shell,
  dual-model-response,
  user-query,
  model-response
) {
  max-width: 100% !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
}

/* Gemini's markdown wrapper caps text blocks (p, h2, ul, ...) at 708px via
   ".enable-extended-and-xl-grid :where(:scope) > :not(#_)". Override only
   those text elements; leave tables and their wrappers on Gemini's own rules
   so table sizing and scrolling stay native. */
.conversation-container
  :is(.markdown, .md-content)
  > :is(
    p,
    h1,
    h2,
    h3,
    h4,
    h5,
    h6,
    ul,
    ol,
    li,
    dl,
    dt,
    dd,
    blockquote,
    figure,
    figcaption,
    hr
  ) {
  max-width: 100% !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
}

.conversation-container :is(pre, code-block, .code-block) {
  max-width: 100% !important;
  box-sizing: border-box !important;
}

/* Gemini pads .table-content by ~90px on each side to align a narrow table
   with its narrow text column. Our text is wider, so remove that padding and
   let the scroll viewport match the response width. The table itself keeps
   Gemini's natural column widths and still scrolls horizontally when needed;
   we deliberately do not shrink or re-wrap table content. */
.conversation-container .table-content,
.conversation-container .table-footer {
  padding-inline: 0 !important;
}

.conversation-container .table-content::-webkit-scrollbar-track {
  margin-inline: 0 !important;
}

/* Phones: Gemini's layout is already full-width and has little room. Don't
   let a narrow percentage or side alignment crush the mobile chat. */
@media (max-width: 768px) {
  .conversation-container {
    width: 100% !important;
    max-width: 100% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
    align-self: stretch !important;
  }

  .input-area-container,
  .initial-input-area-container {
    width: 100% !important;
    max-width: 100% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
  }
}
${inputRules}`;
  }

  return {
    WIDTH_MIN,
    WIDTH_MAX,
    DEFAULTS,
    ALIGNMENTS,
    browserApi,
    normalizeSettings,
    loadSettings,
    saveSettings,
    buildCss,
  };
});
