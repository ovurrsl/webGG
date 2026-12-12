import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

const TARGET_URL = process.env.WEBGG_VISUAL_URL ?? "http://localhost:5174/?preview=ui";
const REF_DIR = process.env.WEBGG_REF_DIR ?? "C:/Users/ovurr/Downloads";
const OUT_DIR =
  process.env.WEBGG_VISUAL_OUT ??
  "C:/Users/ovurr/.gemini/antigravity/brain/9fcaa6d8-52ff-48a6-8685-5112cdbfa3b1/scratch/visual-audit";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const REFERENCE_MAP = {
  "donanim-dark": "Gemini_Generated_Image_6iz3jk6iz3jk6iz3.jpeg",
  "donanim-light": "Gemini_Generated_Image_6iz3jk6iz3jk6iz3.jpeg",
  "aerox-5-dark": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (1).jpeg",
  "aerox-5-rgb-dark": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv.jpeg",
  "apex-pro-dark": "Gemini_Generated_Image_4uxse4uxse4uxse4 (4).jpeg",
  "nova-pro-dark": "Gemini_Generated_Image_4uxse4uxse4uxse4 (1).jpeg",
  "arena-9-dark": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (3).jpeg",
  "qck-prism-dark": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (2).jpeg",
  "ayarlar-dark": "Gemini_Generated_Image_fifueufifueufifu.jpeg",
};

function toDataUrl(filePath, mime) {
  const b64 = readFileSync(filePath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

async function stitchComparison({
  stitchPage,
  liveBuffer,
  refPath,
  viewId,
  passed,
  failedChecks,
  outPath,
}) {
  const liveUrl = `data:image/png;base64,${liveBuffer.toString("base64")}`;
  const hasRef = existsSync(refPath);
  const refUrl = hasRef ? toDataUrl(refPath, "image/jpeg") : "";

  await stitchPage.setViewportSize({ width: 1920, height: 680 });
  await stitchPage.setContent(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
          body { background: #070a11; color: #f8fafc; padding: 14px; }
          .bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 13px; }
          .badge { padding: 3px 10px; border-radius: 999px; font-weight: 700; font-size: 12px; }
          .pass { background: rgba(34, 197, 94, 0.2); color: #4ade80; border: 1px solid rgba(34, 197, 94, 0.45); }
          .fail { background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.45); }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
          .pane { border: 1px solid rgba(129, 140, 248, 0.35); border-radius: 10px; overflow: hidden; background: #0d1220; }
          .cap { padding: 6px 10px; font-size: 11px; color: #94a3b8; border-bottom: 1px solid rgba(255,255,255,0.08); }
          img { display: block; width: 100%; height: 590px; object-fit: contain; background: #05070c; }
        </style>
      </head>
      <body>
        <div class="bar">
          <div><strong>${viewId}</strong> &mdash; Reference: ${path.basename(refPath)}</div>
          <span class="badge ${passed ? "pass" : "fail"}">${passed ? "PASS" : `FAIL: ${failedChecks.join(", ")}`}</span>
        </div>
        <div class="grid">
          <div class="pane">
            <div class="cap">LIVE webGG (1440&times;900)</div>
            <img src="${liveUrl}" />
          </div>
          <div class="pane">
            <div class="cap">TARGET REFERENCE</div>
            ${hasRef ? `<img src="${refUrl}" />` : `<div style="padding:24px;color:#94a3b8">Reference missing</div>`}
          </div>
        </div>
      </body>
    </html>
  `);
  await stitchPage.screenshot({ path: outPath });
}

async function collectDomAudit(page, opts) {
  return page.evaluate((options) => {
    const bodyScrollWidth = document.body.scrollWidth;
    const viewportWidth = window.innerWidth;
    const brokenImages = Array.from(document.querySelectorAll("img")).filter(
      (img) => !img.complete || img.naturalWidth === 0,
    ).length;

    const stage = document.querySelector(".webgg-cam-stage");
    const stageStyle = stage ? getComputedStyle(stage) : null;
    const beforeStyle = stage ? getComputedStyle(stage, "::before") : null;
    const auroraActive = Boolean(
      stageStyle &&
        (stageStyle.backgroundImage.includes("gradient") ||
          beforeStyle?.backgroundImage.includes("gradient")),
    );

    const cards = Array.from(document.querySelectorAll(".card, .webgg-ov-card"));
    const firstCard = cards[0] ?? null;
    const cardStyle = firstCard ? getComputedStyle(firstCard) : null;
    const backdropVal = cardStyle
      ? cardStyle.backdropFilter || cardStyle.webkitBackdropFilter || ""
      : "";
    const glassCards = Boolean(
      cards.length > 0 &&
        backdropVal.includes("blur") &&
        cardStyle &&
        cardStyle.boxShadow !== "none",
    );

    const horizontalTracks = Array.from(document.querySelectorAll(".slider__track")).filter(
      (el) => {
        const r = el.getBoundingClientRect();
        return r.width > r.height && r.width > 0 && r.height > 0;
      },
    );
    const maxHorizontalTrackHeight = horizontalTracks.reduce(
      (max, el) => Math.max(max, el.getBoundingClientRect().height),
      0,
    );
    const slimSliders =
      !options.requireSlimSliders ||
      (horizontalTracks.length > 0 && maxHorizontalTrackHeight <= 10.5);

    const verticalTracks = Array.from(
      document.querySelectorAll('.slider[data-orientation="vertical"] .slider__track'),
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.height > r.width && r.height >= 48;
    });
    const verticalEqSliders = !options.requireVerticalEq || verticalTracks.length >= 10;

    const leaderSvgs = Array.from(
      document.querySelectorAll('svg[data-spatial-leaders="true"]'),
    ).filter((svg) => {
      const r = svg.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const leaderPathCount = leaderSvgs.reduce(
      (sum, svg) => sum + svg.querySelectorAll("path").length,
      0,
    );
    const leaderCircleCount = leaderSvgs.reduce(
      (sum, svg) => sum + svg.querySelectorAll("circle").length,
      0,
    );
    const spatialLeaders =
      !options.requireSpatialLeaders ||
      (leaderSvgs.length > 0 && leaderPathCount >= 2 && leaderCircleCount >= 2);

    const kbd = document.querySelector(".webgg-kbd-board");
    const dock = document.querySelector(".webgg-floating-dock");
    const kbdRect = kbd?.getBoundingClientRect() ?? null;
    const dockRect = dock?.getBoundingClientRect() ?? null;
    const dockNoOverlap = !kbdRect || !dockRect || dockRect.top >= kbdRect.bottom - 1;
    const kbdNoClip = !kbd || kbd.scrollWidth <= kbd.clientWidth + 2;

    const headerEl = document.querySelector("header.webgg-liquid-chrome");
    const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 0;
    const docHeight = Math.round(document.documentElement.scrollHeight);
    const compactHeader = !options.maxHeaderHeight || headerHeight <= options.maxHeaderHeight;
    const compactViewport = !options.maxDocHeight || docHeight <= options.maxDocHeight;

    const text = document.body.textContent ?? "";
    const noTurkishBrokenUpper =
      !text.includes("HİGH") && !text.includes("WİRELESS") && !text.includes("PRİSM");

    return {
      bodyScrollWidth,
      viewportWidth,
      headerHeight,
      docHeight,
      compactHeader,
      compactViewport,
      noHorizontalOverflow: bodyScrollWidth <= viewportWidth,
      brokenImages: brokenImages === 0,
      brokenImageCount: brokenImages,
      auroraActive,
      glassCards,
      cardCount: cards.length,
      slimSliders,
      maxHorizontalTrackHeight: Number(maxHorizontalTrackHeight.toFixed(1)),
      verticalEqSliders,
      verticalTrackCount: verticalTracks.length,
      spatialLeaders,
      leaderPathCount,
      leaderCircleCount,
      dockNoOverlap,
      kbdNoClip,
      noTurkishBrokenUpper,
    };
  }, opts);
}

async function captureAndVerifyView({ page, stitchPage, errors, viewId, opts, results }) {
  const errStart = errors.length;
  await page.waitForTimeout(350);
  const metrics = await collectDomAudit(page, opts);
  const newErrors = errors.slice(errStart);
  const failedChecks = [];

  if (newErrors.length > 0) failedChecks.push(`errors(${newErrors.length})`);
  if (!metrics.brokenImages) failedChecks.push(`brokenImages(${metrics.brokenImageCount})`);
  if (!metrics.noHorizontalOverflow) {
    failedChecks.push(`overflow(${metrics.bodyScrollWidth}>${metrics.viewportWidth})`);
  }
  if (opts.requireAurora && !metrics.auroraActive) failedChecks.push("auroraActive");
  if (!metrics.glassCards) failedChecks.push("glassCards");
  if (!metrics.slimSliders) {
    failedChecks.push(`slimSliders(h=${metrics.maxHorizontalTrackHeight})`);
  }
  if (!metrics.verticalEqSliders) {
    failedChecks.push(`verticalEq(count=${metrics.verticalTrackCount})`);
  }
  if (!metrics.spatialLeaders) {
    failedChecks.push(
      `spatialLeaders(p=${metrics.leaderPathCount},c=${metrics.leaderCircleCount})`,
    );
  }
  if (!metrics.dockNoOverlap) failedChecks.push("dockOverlap");
  if (!metrics.kbdNoClip) failedChecks.push("kbdClip");
  if (!metrics.noTurkishBrokenUpper) failedChecks.push("turkishUpper");
  if (!metrics.compactHeader) failedChecks.push(`headerTooTall(${metrics.headerHeight}px)`);
  if (!metrics.compactViewport) failedChecks.push(`viewportTooTall(${metrics.docHeight}px)`);

  const passed = failedChecks.length === 0;
  const livePath = path.join(OUT_DIR, `live-${viewId}.png`);
  const liveBuffer = await page.screenshot({ path: livePath, fullPage: true });

  const refPath = path.join(REF_DIR, REFERENCE_MAP[viewId]);
  const comparePath = path.join(OUT_DIR, `compare-${viewId}.png`);
  await stitchComparison({
    stitchPage,
    liveBuffer,
    refPath,
    viewId,
    passed,
    failedChecks,
    outPath: comparePath,
  });

  results.push({ viewId, passed, failedChecks, newErrors, metrics });
  console.log(
    `[visual] ${passed ? "PASS" : "FAIL"} ${viewId} — sliders<=10:${metrics.maxHorizontalTrackHeight}px, vertEQ:${metrics.verticalTrackCount}, leaders:${metrics.leaderPathCount}p/${metrics.leaderCircleCount}c${failedChecks.length ? ` | FAIL: ${failedChecks.join(", ")}` : ""}`,
  );
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const executablePath = existsSync(CHROME_PATH) ? CHROME_PATH : undefined;
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const stitchPage = await browser.newPage({ viewport: { width: 1920, height: 680 } });

  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(TARGET_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(450);

  const results = [];

  // 1. Donanım Dark
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "donanim-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: false,
      requireVerticalEq: false,
      requireSpatialLeaders: false,
    },
    results,
  });

  // 2. Donanım Light
  await page
    .getByRole("button", { name: /^Açık$/i })
    .first()
    .click();
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "donanim-light",
    opts: {
      requireAurora: true,
      requireSlimSliders: false,
      requireVerticalEq: false,
      requireSpatialLeaders: false,
    },
    results,
  });
  await page
    .getByRole("button", { name: /^Koyu$/i })
    .first()
    .click();

  // 3. Aerox 5 Wireless Settings (opened directly from Donanım card)
  await page.getByRole("button", { name: /Aerox 5 Wireless — Düzenle/i }).click();
  await page.waitForTimeout(300);
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "aerox-5-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: true,
      requireVerticalEq: false,
      requireSpatialLeaders: true,
    },
    results,
  });

  // 4. Aerox 5 Wireless RGB Tab
  const rgbTab = page.getByRole("tab", { name: /Aydınlatma|RGB/i }).first();
  if (await rgbTab.count()) {
    await rgbTab.click();
  }
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "aerox-5-rgb-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: true,
      requireVerticalEq: false,
      requireSpatialLeaders: true,
    },
    results,
  });

  // Helper to switch device via compact Row-1 breadcrumb select
  const selectDeviceByText = async (pattern) => {
    const sel = page.getByRole("combobox", { name: /Cihaz Değiştir|Switch Device/i });
    const opts = await sel.locator("option").all();
    for (const opt of opts) {
      const txt = (await opt.textContent()) ?? "";
      if (pattern.test(txt)) {
        const val = await opt.getAttribute("value");
        if (val) {
          await sel.selectOption(val);
          return;
        }
      }
    }
    throw new Error(`Device option matching ${pattern} not found`);
  };

  // 5. Apex Pro TKL Wireless Gen 3
  await selectDeviceByText(/Apex Pro TKL/i);
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "apex-pro-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: true,
      requireVerticalEq: false,
      requireSpatialLeaders: true,
    },
    results,
  });

  // 6. Arctis Nova Pro Wireless
  await selectDeviceByText(/Arctis Nova Pro/i);
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "nova-pro-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: true,
      requireVerticalEq: true,
      requireSpatialLeaders: true,
    },
    results,
  });

  // 7. Arena 9
  await selectDeviceByText(/Arena 9/i);
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "arena-9-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: true,
      requireVerticalEq: true,
      requireSpatialLeaders: true,
    },
    results,
  });

  // 8. QcK Prism Cloth XL
  await selectDeviceByText(/QcK Prism/i);
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "qck-prism-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: false,
      requireVerticalEq: false,
      requireSpatialLeaders: true,
    },
    results,
  });

  // 9. Ayarlar
  await page.getByRole("button", { name: /^Ayarlar$/i }).click();
  await captureAndVerifyView({
    page,
    stitchPage,
    errors,
    viewId: "ayarlar-dark",
    opts: {
      requireAurora: true,
      requireSlimSliders: false,
      requireVerticalEq: false,
      requireSpatialLeaders: true,
      maxHeaderHeight: 112,
      maxDocHeight: 1080,
    },
    results,
  });

  await browser.close();

  const reportPath = path.join(OUT_DIR, "report.json");
  writeFileSync(reportPath, JSON.stringify({ target: TARGET_URL, results }, null, 2));

  const failed = results.filter((r) => !r.passed);
  console.log(`\n[visual] Summary: ${results.length - failed.length}/${results.length} passed.`);
  console.log(`[visual] Side-by-side comparisons: ${OUT_DIR}`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

await main();
