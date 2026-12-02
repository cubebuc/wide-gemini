"use strict";

/**
 * Build one clean, channel-neutral extension folder and zip.
 *
 * The same Manifest V3 build works in Chrome and Firefox: Chrome ignores the
 * `browser_specific_settings` key, while Firefox uses it for its add-on id.
 * Only runtime files are copied, so tests and downloaded Gemini captures never
 * ship.
 */

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"),
);
const baseName = `wide-gemini-${manifest.version}`;

fs.rmSync(DIST, { recursive: true, force: true });

const outDir = path.join(DIST, "extension");
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(
  path.join(ROOT, "manifest.json"),
  path.join(outDir, "manifest.json"),
);
for (const entry of ["src", "icons"]) {
  fs.cpSync(path.join(ROOT, entry), path.join(outDir, entry), {
    recursive: true,
  });
}
fs.copyFileSync(path.join(ROOT, "LICENSE"), path.join(outDir, "LICENSE"));

const zipPath = path.join(DIST, `${baseName}.zip`);
execFileSync("zip", ["-r", "-X", "-q", zipPath, "."], { cwd: outDir });

console.log(`folder: ${path.relative(ROOT, outDir)}`);
console.log(`zip:    ${path.relative(ROOT, zipPath)}`);
