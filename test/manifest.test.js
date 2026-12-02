"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"),
);

function pngSize(file) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString("ascii", 1, 4), "PNG", `${file} is a PNG`);
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

test("manifest is a valid Chrome/Firefox Manifest V3 extension", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.name, /Gemini/);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.ok(manifest.description.length > 0);
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.ok(
    manifest.content_scripts[0].matches.includes(
      "https://gemini.google.com/*",
    ),
  );
  assert.deepEqual(manifest.content_scripts[0].js, [
    "src/shared.js",
    "src/content.js",
  ]);
  assert.equal(manifest.content_scripts[0].run_at, "document_start");
  assert.equal(manifest.action.default_popup, "src/popup.html");

  // Chrome-only service worker would break Firefox MV3 loading.
  assert.equal(manifest.background, undefined);
  assert.equal(
    manifest.browser_specific_settings.gecko.id,
    "wide-gemini@widegemini.local",
  );
});

test("every file referenced by the manifest exists", () => {
  const referenced = new Set();
  for (const size of ["16", "32", "48", "128"]) {
    referenced.add(manifest.icons[size]);
  }
  referenced.add(manifest.action.default_popup);
  for (const script of manifest.content_scripts[0].js) {
    referenced.add(script);
  }

  for (const relative of referenced) {
    const absolute = path.join(ROOT, relative);
    assert.ok(fs.existsSync(absolute), `missing ${relative}`);
    assert.ok(fs.statSync(absolute).size > 0, `empty ${relative}`);
  }

  // Popup assets referenced from HTML.
  const popupHtml = fs.readFileSync(
    path.join(ROOT, manifest.action.default_popup),
    "utf8",
  );
  for (const asset of ["popup.css", "popup.js", "shared.js"]) {
    assert.match(popupHtml, new RegExp(asset.replace(".", "\\.")));
    assert.ok(
      fs.existsSync(path.join(ROOT, "src", asset)),
      `missing src/${asset}`,
    );
  }
});

test("icons are square PNGs at the declared sizes", () => {
  for (const size of [16, 32, 48, 128]) {
    const file = path.join(ROOT, manifest.icons[String(size)]);
    const dimensions = pngSize(file);
    assert.deepEqual(dimensions, { width: size, height: size });
  }
});
