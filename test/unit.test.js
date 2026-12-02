"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  WIDTH_MIN,
  WIDTH_MAX,
  DEFAULTS,
  ALIGNMENTS,
  normalizeSettings,
  buildCss,
} = require("../src/shared.js");

test("defaults are sensible", () => {
  assert.deepEqual(DEFAULTS, {
    enabled: true,
    width: 85,
    alignment: "center",
    resizeInput: true,
  });
  assert.equal(WIDTH_MIN, 40);
  assert.equal(WIDTH_MAX, 100);
});

test("normalizeSettings fills in missing and invalid values", () => {
  assert.deepEqual(normalizeSettings(undefined), DEFAULTS);
  assert.deepEqual(normalizeSettings(null), DEFAULTS);
  assert.deepEqual(normalizeSettings({}), DEFAULTS);

  assert.deepEqual(normalizeSettings({ width: 10 }).width, 40);
  assert.deepEqual(normalizeSettings({ width: 500 }).width, 100);
  assert.deepEqual(normalizeSettings({ width: "72.6" }).width, 73);
  assert.deepEqual(normalizeSettings({ width: "nope" }).width, 85);

  assert.equal(normalizeSettings({ alignment: "left" }).alignment, "left");
  assert.equal(normalizeSettings({ alignment: "right" }).alignment, "right");
  assert.equal(normalizeSettings({ alignment: "diagonal" }).alignment, "center");

  assert.equal(normalizeSettings({ enabled: false }).enabled, false);
  assert.equal(normalizeSettings({ enabled: "false" }).enabled, false);
  assert.equal(normalizeSettings({ enabled: "true" }).enabled, true);
  assert.equal(normalizeSettings({ enabled: "yes" }).enabled, true);

  assert.equal(normalizeSettings({ resizeInput: false }).resizeInput, false);
  assert.equal(normalizeSettings({ resizeInput: "false" }).resizeInput, false);
});

test("buildCss returns nothing while disabled", () => {
  assert.equal(buildCss({ enabled: false }), "");
});

test("buildCss uses the requested width and center alignment", () => {
  const css = buildCss({ width: 74, alignment: "center" });
  assert.match(css, /--wg-width: 74%/);
  assert.match(css, /--wg-margin-left: auto/);
  assert.match(css, /--wg-margin-right: auto/);
  assert.match(css, /--wg-align-self: center/);
  assert.match(css, /align-self: var\(--wg-align-self\) !important/);
  assert.match(css, /\.conversation-container/);
  assert.match(css, /\.input-area-container/);
});

test("buildCss handles left and right alignment", () => {
  const left = buildCss({ width: 60, alignment: "left" });
  assert.match(left, /--wg-margin-left: 0/);
  assert.match(left, /--wg-margin-right: auto/);
  assert.match(left, /--wg-align-self: flex-start/);

  const right = buildCss({ width: 60, alignment: "right" });
  assert.match(right, /--wg-margin-left: auto/);
  assert.match(right, /--wg-margin-right: 0/);
  assert.match(right, /--wg-align-self: flex-end/);
});

test("buildCss can leave the composer alone", () => {
  const css = buildCss({ width: 80, resizeInput: false });
  assert.doesNotMatch(css, /Keep the composer aligned/);
  assert.doesNotMatch(
    css,
    /\.initial-input-area-container \{\s*width: var\(--wg-width\) !important;/,
    "desktop composer should keep its native width",
  );
});

test("buildCss targets Gemini's real current DOM structure", () => {
  const css = buildCss({});
  for (const selector of [
    "#chat-history",
    "infinite-scroller.chat-history",
    ".conversation-container",
    ".model-response-text",
    ".response-container-header",
    ".response-container-footer",
    ".input-area-container",
    ".initial-input-area-container",
    "model-response-disclaimers",
    ".table-content",
  ]) {
    assert.ok(css.includes(selector), `expected CSS to target ${selector}`);
  }
  assert.match(
    css,
    /:is\(\.markdown, \.md-content\)[\s\S]*?>\s*:is\(/,
    "markdown text children should be widened",
  );
  assert.doesNotMatch(
    css,
    /:is\(\.markdown, \.md-content\)\s*>\s*\*/,
    "tables must not be caught by the broad markdown child rule",
  );
  assert.match(css, /\.table-content[\s\S]*padding-inline: 0 !important/);
  assert.match(css, /@media \(max-width: 768px\)/);
  assert.doesNotMatch(css, /table-layout: fixed/);
  assert.doesNotMatch(css, /overflow-wrap: anywhere/);
  assert.doesNotMatch(css, /fieldset\.input-area-container/);
});

test("alignment table is complete", () => {
  assert.deepEqual(Object.keys(ALIGNMENTS).sort(), [
    "center",
    "left",
    "right",
  ]);
});
