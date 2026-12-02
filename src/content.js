/**
 * Content script: keeps a single generated <style> element in sync with the
 * saved settings. Gemini is a single-page app, so CSS-only changes survive
 * navigation without observing or modifying the DOM.
 */
(function () {
  "use strict";

  const { DEFAULTS, normalizeSettings, loadSettings, buildCss, browserApi } =
    globalThis.WideGemini;

  const STYLE_ID = "wide-gemini-styles";
  const ROOT_ATTR = "data-wide-gemini";

  let settings = { ...DEFAULTS };

  function apply() {
    const root = document.documentElement;
    let style = document.getElementById(STYLE_ID);

    if (!settings.enabled) {
      if (style) style.remove();
      root.removeAttribute(ROOT_ATTR);
      return;
    }

    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      // At document_start <head> may not exist yet; <html> is always there.
      (document.head || root).appendChild(style);
    }

    const css = buildCss(settings);
    if (style.textContent !== css) style.textContent = css;
    root.setAttribute(ROOT_ATTR, settings.alignment);
  }

  async function init() {
    try {
      settings = await loadSettings();
    } catch (error) {
      // Never leave the page broken if storage is unavailable.
      console.warn("[Wide Gemini] Could not read settings:", error);
      settings = normalizeSettings(DEFAULTS);
    }
    apply();
  }

  const api = browserApi();

  api.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    if (!Object.keys(DEFAULTS).some((key) => key in changes)) return;

    const next = { ...settings };
    for (const [key, change] of Object.entries(changes)) {
      next[key] = change.newValue;
    }
    settings = normalizeSettings(next);
    apply();
  });

  init();
})();
