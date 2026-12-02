"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  chromeAvailable,
  prepareExtension,
  startServer,
  launchBrowser,
  readMetrics,
  waitForStyle,
  openPopup,
  getStoredSettings,
  setWidthInPopup,
} = require("./helpers");

const fixture = fs.readFileSync(
  path.join(__dirname, "fixtures", "gemini-mock.html"),
  "utf8",
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test(
  "Wide Gemini applies width + alignment and saves settings end-to-end",
  { timeout: 120000, skip: chromeAvailable() ? false : "Chrome not installed" },
  async (t) => {
    const extensionDir = prepareExtension();
    const server = await startServer(fixture);
    const { browser, extensionId } = await launchBrowser(extensionDir);

    try {
      const page = await browser.newPage();
      await page.goto(server.url, { waitUntil: "load" });
      await waitForStyle(page, "85%", "center");

      let metrics = await readMetrics(page);
      t.diagnostic(
        `default 85% center: column ${metrics.conversation.width.toFixed(1)}px, ` +
          `text ${metrics.text.width.toFixed(1)}px, paragraph ${metrics.paragraph.width.toFixed(1)}px, ` +
          `table ${metrics.table.width.toFixed(1)}px (scroll ${metrics.tableContent.scrollWidth}/${metrics.tableContent.clientWidth}), ` +
          `pane ${metrics.conversationParentContentWidth.toFixed(1)}px, ` +
          `margins ${metrics.conversation.marginLeft.toFixed(1)}/${metrics.conversation.marginRight.toFixed(1)}`,
      );

      assert.equal(metrics.styleApplied, true);
      assert.equal(metrics.rootAlignment, "center");
      assert.equal(metrics.cssWidth, "85%");
      assert.ok(
        Math.abs(metrics.conversation.width - metrics.conversationParentContentWidth * 0.85) < 2,
        "conversation column should be 85% of the chat pane",
      );
      assert.ok(
        Math.abs(metrics.text.width - metrics.conversation.width) < 2,
        "message text element should fill the widened column",
      );
      assert.ok(
        Math.abs(metrics.paragraph.width - metrics.conversation.width) < 2,
        "actual paragraph blocks should fill the widened column, not stay at 708px",
      );
      assert.ok(
        Math.abs(metrics.conversation.marginLeft - metrics.conversation.marginRight) < 1,
        "center alignment should have equal margins",
      );
      assert.ok(
        metrics.paragraph.width > 900,
        "paragraph text should be much wider than Gemini's native 708px cap",
      );
      assert.ok(metrics.table, "mock should contain a table");
      assert.ok(
        Math.abs(
          metrics.tableContent.clientWidth - metrics.conversation.width,
        ) < 2,
        "table scroll viewport should match the widened response width",
      );
      assert.ok(
        metrics.table.width > metrics.tableContent.clientWidth,
        "wide table should keep its natural width instead of being squeezed",
      );
      assert.equal(
        metrics.tableContent.hasHorizontalScroll,
        true,
        "wide table should stay horizontally scrollable when it does not fit",
      );
      const scrollLeft = await page.$eval(".table-content", (element) => {
        element.scrollLeft = 150;
        return element.scrollLeft;
      });
      assert.ok(scrollLeft > 0, "wide table should scroll left-to-right");
      await page.$eval(".table-content", (element) => {
        element.scrollLeft = 0;
      });

      const popup = await openPopup(browser, extensionId);
      try {
        assert.equal(await popup.$eval("#width", (el) => el.value), "85");
        assert.equal(
          await popup.$eval('[data-align="center"]', (el) =>
            el.getAttribute("aria-pressed"),
          ),
          "true",
        );

        await setWidthInPopup(popup, 62);
        await popup.click('[data-align="left"]');
        await sleep(400);

        const stored = await getStoredSettings(popup);
        assert.equal(stored.width, 62);
        assert.equal(stored.alignment, "left");
        assert.equal(stored.enabled, true);

        await waitForStyle(page, "62%", "left");
        metrics = await readMetrics(page);
        t.diagnostic(
          `popup 62% left: column ${metrics.conversation.width.toFixed(1)}px, ` +
            `text ${metrics.text.width.toFixed(1)}px, paragraph ${metrics.paragraph.width.toFixed(1)}px, ` +
            `margins ${metrics.conversation.marginLeft.toFixed(1)}/${metrics.conversation.marginRight.toFixed(1)}, ` +
            `input ${metrics.input.width.toFixed(1)}px`,
        );

        assert.ok(
          Math.abs(metrics.conversation.width - metrics.conversationParentContentWidth * 0.62) < 2,
          "popup width change should reach the open Gemini tab",
        );
        assert.ok(metrics.conversation.marginLeft < 1, "left alignment should hug the left");
        assert.ok(metrics.conversation.marginRight > 10, "left alignment should leave space on the right");
        assert.ok(
          Math.abs(metrics.paragraph.width - metrics.conversation.width) < 2,
          "paragraph text should follow the changed width",
        );
        assert.ok(
          Math.abs(metrics.input.width - metrics.conversation.width) < 2,
          "input box should match the conversation width",
        );

        await setWidthInPopup(popup, 75);
        await popup.click('[data-align="right"]');
        await sleep(400);
        await waitForStyle(page, "75%", "right");
        metrics = await readMetrics(page);
        t.diagnostic(
          `popup 75% right: column ${metrics.conversation.width.toFixed(1)}px, ` +
            `margins ${metrics.conversation.marginLeft.toFixed(1)}/${metrics.conversation.marginRight.toFixed(1)}`,
        );
        assert.ok(metrics.conversation.marginRight < 1, "right alignment should hug the right");
        assert.ok(metrics.conversation.marginLeft > 10, "right alignment should leave space on the left");

        await popup.click(".switch");
        await page.waitForFunction(
          () => !document.getElementById("wide-gemini-styles"),
          { timeout: 10000 },
        );
        metrics = await readMetrics(page);
        t.diagnostic(
          `disabled: style=${metrics.styleApplied}, paragraph ${metrics.paragraph.width.toFixed(1)}px ` +
            `(native Gemini cap)`,
        );
        assert.equal(metrics.styleApplied, false);
        assert.ok(
          Math.abs(metrics.paragraph.width - 708) < 2,
          "disabling should restore Gemini's native 708px text width",
        );

        await popup.click(".switch");
        await waitForStyle(page, "75%", "right");
        await popup.click("#reset");
        await sleep(400);
        assert.equal(await popup.$eval("#width", (el) => el.value), "85");
        await waitForStyle(page, "85%", "center");
        metrics = await readMetrics(page);
        assert.ok(
          Math.abs(metrics.conversation.width - metrics.conversationParentContentWidth * 0.85) < 2,
        );

        await popup.click("#resize-input");
        await sleep(400);
        metrics = await readMetrics(page);
        t.diagnostic(
          `input resize off: input ${metrics.input.width.toFixed(1)}px, column ${metrics.conversation.width.toFixed(1)}px`,
        );
        assert.ok(
          Math.abs(metrics.input.width - 724) < 2,
          "turning off input resizing should restore the native input width",
        );
      } finally {
        await popup.close();
      }

      const artifacts = path.join(__dirname, "artifacts");
      fs.mkdirSync(artifacts, { recursive: true });
      await page.screenshot({
        path: path.join(artifacts, "wide-gemini-85-center.png"),
      });
    } finally {
      await browser.close();
      await server.close();
      fs.rmSync(extensionDir, { recursive: true, force: true });
    }
  },
);
