"use strict";

const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const puppeteer = require("puppeteer-core");

const ROOT = path.resolve(__dirname, "..");

/**
 * Branded Chrome 137+ ignores --load-extension, so the primary path uses the
 * CDP Extensions.loadUnpacked command (Chrome 152+). A CHROME_PATH override
 * can point at Chromium or Chrome for Testing, which fall back to the CLI flag.
 */
function findChromePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  // Playwright's Chromium build is an excellent "Chrome for Testing"
  // substitute and still honours --load-extension.
  const playwrightDir = path.join(
    os.homedir(),
    ".cache",
    "ms-playwright",
  );
  try {
    const builds = fs
      .readdirSync(playwrightDir)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const build of builds) {
      const candidate = path.join(
        playwrightDir,
        build,
        "chrome-linux64",
        "chrome",
      );
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // Playwright browsers are not installed.
  }

  const cacheDir =
    process.env.PUPPETEER_CACHE_DIR ||
    path.join(os.homedir(), ".cache", "puppeteer");
  const chromeDir = path.join(cacheDir, "chrome");
  try {
    const builds = fs
      .readdirSync(chromeDir)
      .filter((name) => name.startsWith("linux-"))
      .sort()
      .reverse();
    for (const build of builds) {
      const candidate = path.join(chromeDir, build, "chrome-linux64", "chrome");
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // No Chrome for Testing cache.
  }

  for (const candidate of [
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const CHROME_PATH = findChromePath();

function chromeAvailable() {
  return Boolean(CHROME_PATH);
}

/**
 * Copy the real extension to a temp directory, then add a localhost content
 * script match and a tiny background worker so the test can find its id.
 * The production manifest is not modified.
 */
function prepareExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wide-gemini-ext-"));
  for (const entry of ["manifest.json", "src", "icons"]) {
    fs.cpSync(path.join(ROOT, entry), path.join(dir, entry), {
      recursive: true,
    });
  }

  const manifestPath = path.join(dir, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.content_scripts[0].matches.push("http://127.0.0.1/*");
  // Chrome doesn't need the Firefox-only key; keep the test copy Chrome-clean.
  delete manifest.browser_specific_settings;
  manifest.background = { service_worker: "test-background.js" };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  fs.writeFileSync(
    path.join(dir, "test-background.js"),
    "/* test-only worker so Puppeteer can discover the extension id */\n",
  );

  return dir;
}

function startServer(html) {
  const server = http.createServer((req, res) => {
    if (req.url === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

const COMMON_ARGS = [
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--disable-background-networking",
  "--no-first-run",
  "--window-size=1400,900",
];

async function launchLegacy(extensionDir) {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    defaultViewport: { width: 1400, height: 900 },
    args: [
      ...COMMON_ARGS,
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
    ],
  });

  const target = await browser.waitForTarget(
    (candidate) =>
      candidate.type() === "service_worker" &&
      candidate.url().startsWith("chrome-extension://"),
    { timeout: 20000 },
  );

  return { browser, extensionId: new URL(target.url()).host };
}

async function launchBrowser(extensionDir) {
  const isBrandedChrome =
    /google-chrome/.test(CHROME_PATH) &&
    !/ms-playwright|puppeteer/.test(CHROME_PATH);
  if (process.env.WIDE_GEMINI_LEGACY_LOAD || !isBrandedChrome) {
    return launchLegacy(extensionDir);
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: process.env.HEADFUL ? false : true,
    pipe: true,
    defaultViewport: { width: 1400, height: 900 },
    args: [...COMMON_ARGS, "--enable-unsafe-extension-debugging"],
  });

  try {
    const session = await browser.target().createCDPSession();
    const { id } = await session.send("Extensions.loadUnpacked", {
      path: extensionDir,
    });
    return { browser, extensionId: id };
  } catch (error) {
    // Chromium/Chrome for Testing support the CLI flag instead.
    await browser.close();
    if (process.env.WIDE_GEMINI_DEBUG) {
      console.warn("CDP extension load failed, using --load-extension:", error);
    }
    return launchLegacy(extensionDir);
  }
}

function readMetrics(page) {
  return page.evaluate(() => {
    const pick = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        width: rect.width,
        left: rect.left,
        right: rect.right,
        marginLeft: Number.parseFloat(style.marginLeft) || 0,
        marginRight: Number.parseFloat(style.marginRight) || 0,
        maxWidth: style.maxWidth,
      };
    };

    const history = document.querySelector("#chat-history");
    const historyStyle = history ? getComputedStyle(history) : null;
    const conversation = document.querySelector(".conversation-container");
    const conversationParent = conversation && conversation.parentElement;
    const conversationParentStyle = conversationParent
      ? getComputedStyle(conversationParent)
      : null;
    const rootStyle = getComputedStyle(document.documentElement);

    return {
      conversation: pick(".conversation-container"),
      text: pick(".model-response-text"),
      paragraph: pick(".markdown > p"),
      input: pick(".input-area-container"),
      table: pick(".table-content table"),
      tableColumns: (() => {
        const row = document.querySelector(
          ".table-content table thead tr, .table-content table tbody tr",
        );
        return row ? row.children.length : 0;
      })(),
      tableContent: (() => {
        const element = document.querySelector(".table-content");
        if (!element) return null;
        return {
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
          hasHorizontalScroll: element.scrollWidth > element.clientWidth + 1,
        };
      })(),
      historyContentWidth:
        history && historyStyle
          ? history.clientWidth -
            (Number.parseFloat(historyStyle.paddingLeft) || 0) -
            (Number.parseFloat(historyStyle.paddingRight) || 0)
          : 0,
      conversationParentContentWidth:
        conversationParent && conversationParentStyle
          ? conversationParent.clientWidth -
            (Number.parseFloat(conversationParentStyle.paddingLeft) || 0) -
            (Number.parseFloat(conversationParentStyle.paddingRight) || 0)
          : 0,
      styleApplied: Boolean(document.getElementById("wide-gemini-styles")),
      rootAlignment: document.documentElement.getAttribute("data-wide-gemini"),
      cssWidth: rootStyle.getPropertyValue("--wg-width").trim(),
    };
  });
}

async function waitForStyle(page, expectedWidth, expectedAlignment) {
  await page.waitForFunction(
    (width, alignment) => {
      const style = document.getElementById("wide-gemini-styles");
      if (!style) return false;
      const root = document.documentElement;
      return (
        getComputedStyle(root).getPropertyValue("--wg-width").trim() ===
          width && root.getAttribute("data-wide-gemini") === alignment
      );
    },
    { timeout: 10000 },
    expectedWidth,
    expectedAlignment,
  );
}

async function openPopup(browser, extensionId) {
  const page = await browser.newPage();
  await page.goto(`chrome-extension://${extensionId}/src/popup.html`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForSelector("#width");
  return page;
}

async function getStoredSettings(popupPage) {
  return popupPage.evaluate(() => chrome.storage.sync.get(null));
}

async function setWidthInPopup(popupPage, width) {
  await popupPage.$eval(
    "#width",
    (element, value) => {
      element.value = String(value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    },
    width,
  );
}

module.exports = {
  CHROME_PATH,
  ROOT,
  chromeAvailable,
  prepareExtension,
  startServer,
  launchBrowser,
  readMetrics,
  waitForStyle,
  openPopup,
  getStoredSettings,
  setWidthInPopup,
};
