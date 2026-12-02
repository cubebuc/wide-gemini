"use strict";

/**
 * Optional verification against real "Save page as" captures from
 * gemini.google.com. Tests are skipped automatically when no captures exist.
 *
 * Captures are used only as local layout fixtures: scripts, external links and
 * iframes are stripped, and every non-localhost request is blocked.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  ROOT,
  chromeAvailable,
  prepareExtension,
  startServer,
  launchBrowser,
  readMetrics,
  waitForStyle,
  openPopup,
} = require("./helpers");

function findSavedPages() {
  return fs
    .readdirSync(ROOT)
    .filter(
      (file) =>
        file.endsWith(".html") &&
        file.includes("Google Gemini") &&
        !file.startsWith("test"),
    );
}

function sanitize(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<iframe\b[^>]*>/gi, "")
    .replace(/<base[^>]*>/gi, "");
}

const savedPages = findSavedPages();
const skip = savedPages.length
  ? chromeAvailable()
    ? false
    : "Chrome for Testing not installed"
  : "No saved Gemini HTML capture found";

test(
  "Wide Gemini works on real Gemini page captures (including wide tables)",
  { timeout: 180000, skip },
  async (t) => {
    const extensionDir = prepareExtension();
    const { browser, extensionId } = await launchBrowser(extensionDir);
    const artifacts = path.join(__dirname, "artifacts");
    fs.mkdirSync(artifacts, { recursive: true });

    try {
      for (const [index, file] of savedPages.entries()) {
        await t.test(file, async () => {
          const html = sanitize(
            fs.readFileSync(path.join(ROOT, file), "utf8"),
          );
          const server = await startServer(html);
          const page = await browser.newPage();

          try {
            await page.setRequestInterception(true);
            page.on("request", (request) => {
              const url = request.url();
              if (
                url.startsWith(server.url) ||
                url.startsWith("data:") ||
                url.startsWith("blob:")
              ) {
                request.continue();
              } else {
                request.abort();
              }
            });

            await page.goto(server.url, {
              waitUntil: "domcontentloaded",
              timeout: 30000,
            });
            await waitForStyle(page, "85%", "center");
            await page.waitForSelector(".conversation-container", {
              timeout: 15000,
            });

            let metrics = await readMetrics(page);
            t.diagnostic(
              `real capture 85% center: column ${metrics.conversation.width.toFixed(1)}px, ` +
                `text ${metrics.text.width.toFixed(1)}px, paragraph ${metrics.paragraph.width.toFixed(1)}px, ` +
                `pane ${metrics.conversationParentContentWidth.toFixed(1)}px, ` +
                `margins ${metrics.conversation.marginLeft.toFixed(1)}/${metrics.conversation.marginRight.toFixed(1)}` +
                (metrics.table
                  ? `, table ${metrics.table.width.toFixed(1)}px ` +
                    `(scroll ${metrics.tableContent.scrollWidth}/${metrics.tableContent.clientWidth})`
                  : ""),
            );

            assert.ok(
              Math.abs(
                metrics.conversation.width - metrics.conversationParentContentWidth * 0.85,
              ) < 3,
              "real .conversation-container should be 85% of #chat-history",
            );
            assert.ok(
              Math.abs(metrics.text.width - metrics.conversation.width) < 12,
              "real .model-response-text should fill the widened column",
            );
            assert.ok(
              Math.abs(metrics.paragraph.width - metrics.conversation.width) < 12,
              "real markdown paragraph blocks should fill the widened column",
            );
            assert.ok(
              metrics.paragraph.width > 900,
              "real Gemini paragraph text should be wider than the native 708px cap",
            );
            assert.ok(
              Math.abs(
                metrics.conversation.marginLeft -
                  metrics.conversation.marginRight,
              ) < 2,
              "center alignment should be centered in the real page",
            );

            if (metrics.table) {
              assert.ok(
                Math.abs(
                  metrics.tableContent.clientWidth -
                    metrics.conversation.width,
                ) < 3,
                "real table's visible scroll viewport should match the response width",
              );

              // Wide tables must keep their natural width and scroll; narrow
              // tables are allowed to fit without a scrollbar.
              if (metrics.tableColumns >= 7) {
                assert.ok(
                  metrics.table.width > metrics.tableContent.clientWidth,
                  "real wide table should keep its natural width instead of being squeezed",
                );
                assert.equal(
                  metrics.tableContent.hasHorizontalScroll,
                  true,
                  "real wide table should remain horizontally scrollable",
                );
                const scrollLeft = await page.$eval(
                  ".table-content",
                  (element) => {
                    element.scrollLeft = 150;
                    return element.scrollLeft;
                  },
                );
                assert.ok(
                  scrollLeft > 0,
                  "real wide table should scroll left-to-right",
                );
                await page.$eval(".table-content", (element) => {
                  element.scrollLeft = 0;
                });
              }
            }

            const screenshotName = file
              .replace(/[^a-z0-9]+/gi, "-")
              .replace(/^-|-$/g, "")
              .slice(0, 60);
            await page.screenshot({
              path: path.join(artifacts, `real-${screenshotName}.png`),
            });

            if (index === 0) {
              const popup = await openPopup(browser, extensionId);
              try {
                await popup.click(".switch");
                await page.waitForFunction(
                  () => !document.getElementById("wide-gemini-styles"),
                  { timeout: 10000 },
                );
                metrics = await readMetrics(page);
                t.diagnostic(
                  `real capture disabled: paragraph ${metrics.paragraph.width.toFixed(1)}px (native)`,
                );
                assert.ok(
                  metrics.paragraph.width >= 700 &&
                    metrics.paragraph.width <= 712,
                  "native real Gemini paragraph should be about 708px",
                );

                await popup.click(".switch");
                await waitForStyle(page, "85%", "center");
              } finally {
                await popup.close();
              }
            }
          } finally {
            await page.close();
            await server.close();
          }
        });
      }
    } finally {
      await browser.close();
      fs.rmSync(extensionDir, { recursive: true, force: true });
    }
  },
);
