/**
 * Popup UI. Every change is written to storage.sync; the content script listens
 * for storage changes, so the open Gemini tab updates live.
 */
(function () {
  "use strict";

  const {
    WIDTH_MIN,
    WIDTH_MAX,
    DEFAULTS,
    normalizeSettings,
    loadSettings,
    saveSettings,
  } = globalThis.WideGemini;

  const els = {
    enabled: document.getElementById("enabled"),
    width: document.getElementById("width"),
    widthValue: document.getElementById("width-value"),
    resizeInput: document.getElementById("resize-input"),
    reset: document.getElementById("reset"),
    hint: document.getElementById("hint"),
    controls: document.getElementById("controls"),
    alignButtons: Array.from(document.querySelectorAll("[data-align]")),
  };

  let settings = normalizeSettings(DEFAULTS);
  let saveTimer = null;
  let hintTimer = null;

  function render() {
    els.enabled.checked = settings.enabled;
    els.width.value = String(settings.width);
    els.widthValue.textContent = `${settings.width}%`;
    els.width.setAttribute("aria-valuetext", `${settings.width} percent`);
    els.width.style.setProperty(
      "--fill",
      `${((settings.width - WIDTH_MIN) / (WIDTH_MAX - WIDTH_MIN)) * 100}%`,
    );
    els.resizeInput.checked = settings.resizeInput;
    els.controls.classList.toggle("is-off", !settings.enabled);

    for (const button of els.alignButtons) {
      const active = button.dataset.align === settings.alignment;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  function showHint(text, temporary) {
    clearTimeout(hintTimer);
    els.hint.textContent = text;
    if (temporary) {
      hintTimer = setTimeout(() => {
        els.hint.textContent = "Changes save automatically";
      }, 1600);
    }
  }

  async function persist() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      await saveSettings(settings);
      showHint("Saved", true);
    } catch (error) {
      console.error("[Wide Gemini] Could not save settings:", error);
      showHint("Could not save settings", true);
    }
  }

  function update(patch, immediate) {
    settings = normalizeSettings({ ...settings, ...patch });
    render();
    clearTimeout(saveTimer);
    if (immediate) {
      persist();
    } else {
      // Slider drags fire rapidly; debounce so sync storage is not flooded.
      saveTimer = setTimeout(persist, 150);
    }
  }

  els.enabled.addEventListener("change", () => {
    update({ enabled: els.enabled.checked }, true);
  });

  els.width.addEventListener("input", () => {
    update({ width: els.width.value });
  });

  els.width.addEventListener("change", () => {
    update({ width: els.width.value }, true);
  });

  els.resizeInput.addEventListener("change", () => {
    update({ resizeInput: els.resizeInput.checked }, true);
  });

  for (const button of els.alignButtons) {
    button.addEventListener("click", () => {
      update({ alignment: button.dataset.align }, true);
    });
  }

  els.reset.addEventListener("click", () => {
    settings = normalizeSettings(DEFAULTS);
    render();
    persist();
  });

  async function init() {
    render();
    try {
      settings = await loadSettings();
    } catch (error) {
      console.error("[Wide Gemini] Could not load settings:", error);
      showHint("Using defaults", true);
    }
    render();
  }

  init();
})();
