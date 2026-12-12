import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { injectFullSuiteE2eMocks } from "./e2e-full-suite-mocks.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

// biome-ignore lint/suspicious/noUndeclaredEnvVars: optional audit runtime override
const TARGET_URL = process.env.WEBGG_VISUAL_URL ?? "http://127.0.0.1:5174/";
// biome-ignore lint/suspicious/noUndeclaredEnvVars: optional audit runtime override
const REF_DIR = process.env.WEBGG_REF_DIR ?? "C:/Users/ovurr/Downloads";
const OUT_DIR =
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: optional audit runtime override
  process.env.WEBGG_VISUAL_OUT ?? path.resolve(".tmp/visual-audit");

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const REFERENCE_MAP = {
  "1-1-donanim-dark": "Gemini_Generated_Image_fifueufifueufifu (3).jpeg",
  "1-1-donanim-light": "Gemini_Generated_Image_fifueufifueufifu (3).jpeg",
  "1-2-webhid-eslestirme": "Gemini_Generated_Image_fifueufifueufifu (1).jpeg",
  "1-3-prism-3d-rgb": "Gemini_Generated_Image_fifueufifueufifu (2).jpeg",
  "1-4-sistem-ayarlari": "Gemini_Generated_Image_fifueufifueufifu.jpeg",
  "2-1-sonar-mikser": "Gemini_Generated_Image_fifueufifueufifu (4).jpeg",
  "2-2-sonar-oyun": "Gemini_Generated_Image_fifueufifueufifu (4).jpeg",
  "2-3-sonar-sohbet": "Gemini_Generated_Image_fifueufifueufifu (4).jpeg",
  "2-4-sonar-mikrofon": "Gemini_Generated_Image_fifueufifueufifu (4).jpeg",
  "3-1-aerox3-ayarlar": "Gemini_Generated_Image_pqt7jvpqt7jvpqt7 (16).jpeg",
  "3-2-aerox3-gelismis": "Gemini_Generated_Image_pqt7jvpqt7jvpqt7 (16).jpeg",
  "3-3-aerox3-aydinlatma": "Gemini_Generated_Image_pqt7jvpqt7jvpqt7 (14).jpeg",
  "4-1-aerox5-ayarlar": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (1).jpeg",
  "4-2-aerox5-aydinlatma": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv.jpeg",
  "5-1-apex-tus-atamalari": "Gemini_Generated_Image_4uxse4uxse4uxse4 (4).jpeg",
  "5-2-apex-aktivasyon": "Gemini_Generated_Image_4uxse4uxse4uxse4 (4).jpeg",
  "5-3-apex-cift-aktivasyon": "Gemini_Generated_Image_4uxse4uxse4uxse4 (4).jpeg",
  "5-4-apex-meta-atamalari": "Gemini_Generated_Image_4uxse4uxse4uxse4 (3).jpeg",
  "5-5-apex-oled-ayarlar": "Gemini_Generated_Image_4uxse4uxse4uxse4 (2).jpeg",
  "6-1-novapro-ses": "Gemini_Generated_Image_4uxse4uxse4uxse4 (1).jpeg",
  "6-2-novapro-ayarlar": "Gemini_Generated_Image_4uxse4uxse4uxse4.jpeg",
  "7-1-arena9-ayarlar": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (4).jpeg",
  "7-2-arena9-aydinlatma": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (3).jpeg",
  "8-1-qck-prism-rgb": "Gemini_Generated_Image_c3zvm4c3zvm4c3zv (2).jpeg",
};

async function isUrlReachable(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensurePreviewServer(targetUrl) {
  if (await isUrlReachable(targetUrl)) {
    return null;
  }

  const parsed = new URL(targetUrl);
  const port = parsed.port || "5174";
  const host = parsed.hostname || "127.0.0.1";
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Visual audit target ${targetUrl} is unreachable.`);
  }

  const distIndex = path.resolve("apps/web/dist/index.html");
  if (!existsSync(distIndex)) {
    throw new Error(
      "apps/web/dist/index.html missing — run `pnpm --filter @webgg/web build` first.",
    );
  }

  const child = spawn(
    `pnpm --filter @webgg/web preview --port ${port} --host ${host} --strictPort`,
    {
      shell: true,
      stdio: "ignore",
      detached: false,
    },
  );

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await isUrlReachable(targetUrl)) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  child.kill();
  throw new Error(`Timed out waiting for preview server at ${targetUrl}`);
}

function stopPreviewServer(child) {
  if (!child?.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      shell: false,
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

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
    const beforeStyle = stage ? getComputedStyle(stage, "::before") : null;
    const noRainbowAurora =
      !beforeStyle || beforeStyle.backgroundImage === "none" || beforeStyle.content === "none";

    const heroCore = document.querySelector(".webgg-hero-core, .webgg-stage-center");
    const heroStyle = heroCore ? getComputedStyle(heroCore) : null;
    const studioSpotlightActive =
      !options.requireSpotlight || Boolean(heroStyle?.backgroundImage.includes("radial-gradient"));

    const asideCount = document.querySelectorAll("aside").length;
    const noAside = asideCount === 0;

    const floatingDocks = document.querySelectorAll(".webgg-floating-dock").length;
    const bottomCapsules = document.querySelectorAll(".webgg-bottom-capsule").length;
    const dockCount = Math.max(floatingDocks, bottomCapsules);
    const singleBottomDock = floatingDocks <= 1 && bottomCapsules <= 1;

    const topCap = document.querySelector(".webgg-top-capsule");
    const secCaps = Array.from(document.querySelectorAll(".webgg-secondary-capsule")).filter(
      (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      },
    );
    let capsuleAligned = true;
    let capsuleDeltaPx = 0;
    if (topCap && secCaps.length > 0) {
      const topRect = topCap.getBoundingClientRect();
      for (const sec of secCaps) {
        const secRect = sec.getBoundingClientRect();
        const delta = Math.max(
          Math.abs(topRect.left - secRect.left),
          Math.abs(topRect.right - secRect.right),
        );
        capsuleDeltaPx = Math.max(capsuleDeltaPx, delta);
        if (delta > 3) {
          capsuleAligned = false;
        }
      }
    }

    const glassPills = Array.from(
      document.querySelectorAll(".webgg-glass-pill, .webgg-top-tab-capsule"),
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const firstPillStyle = glassPills[0] ? getComputedStyle(glassPills[0]) : null;
    const pillBackdrop = firstPillStyle
      ? firstPillStyle.backdropFilter || firstPillStyle.webkitBackdropFilter || ""
      : "";
    const liquidGlassChrome = Boolean(
      glassPills.length > 0 &&
        pillBackdrop.includes("blur") &&
        firstPillStyle &&
        firstPillStyle.boxShadow !== "none",
    );

    const hasMorphSearch = Boolean(document.querySelector('[data-morph-search="true"]'));
    const hasIconGroup = Boolean(document.querySelector('[data-toolbar-group="icons"]'));
    const hasIdentityGroup = Boolean(document.querySelector('[data-toolbar-group="identity"]'));
    const threeTrailingShapes = hasMorphSearch && hasIconGroup && hasIdentityGroup;
    const isolatedBackPresent = Boolean(document.querySelector('[data-isolated-back="true"]'));
    const isolatedBackOk = options.requireMatteHomeCards
      ? !isolatedBackPresent
      : isolatedBackPresent;

    let glassCards = false;
    let cardCount = 0;
    if (options.requireMatteHomeCards) {
      const ovCards = Array.from(document.querySelectorAll(".webgg-ov-card"));
      cardCount = ovCards.length;
      const ovStyle = ovCards[0] ? getComputedStyle(ovCards[0]) : null;
      const ovBackdrop = ovStyle
        ? ovStyle.backdropFilter || ovStyle.webkitBackdropFilter || ""
        : "";
      const matteOk =
        ovCards.length > 0 &&
        (ovBackdrop === "" || ovBackdrop === "none") &&
        ovStyle?.borderRadius === "28px";
      glassCards = liquidGlassChrome && matteOk && threeTrailingShapes;
    } else {
      const inspectorCards = Array.from(
        document.querySelectorAll(".card, .webgg-glass-card"),
      ).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      cardCount = inspectorCards.length;
      const firstCard = inspectorCards[0] ?? null;
      const cardStyle = firstCard ? getComputedStyle(firstCard) : null;
      const backdropVal = cardStyle
        ? cardStyle.backdropFilter || cardStyle.webkitBackdropFilter || ""
        : "";
      glassCards = Boolean(
        liquidGlassChrome &&
          threeTrailingShapes &&
          isolatedBackOk &&
          inspectorCards.length > 0 &&
          backdropVal.includes("blur") &&
          cardStyle &&
          cardStyle.boxShadow !== "none",
      );
    }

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
    const dock = document.querySelector(".webgg-bottom-capsule, .webgg-floating-dock");
    const kbdRect = kbd?.getBoundingClientRect() ?? null;
    const dockRect = dock?.getBoundingClientRect() ?? null;
    const dockNoOverlap = !kbdRect || !dockRect || dockRect.top >= kbdRect.bottom - 1;
    const kbdNoClip = !kbd || kbd.scrollWidth <= kbd.clientWidth + 2;

    const headerEl = document.querySelector(
      "header.webgg-liquid-chrome, header, .webgg-top-capsule",
    );
    const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 0;
    const docHeight = Math.round(document.documentElement.scrollHeight);
    const compactHeader = !options.maxHeaderHeight || headerHeight <= options.maxHeaderHeight;
    const compactViewport = !options.maxDocHeight || docHeight <= options.maxDocHeight;

    const topCapsule = document.querySelector(".webgg-top-capsule");
    const row1 = topCapsule?.firstElementChild ?? null;
    const leftBlock = row1?.firstElementChild ?? null;
    const row1Search = topCapsule?.querySelector('input[type="search"]') ?? null;
    let row1NoOverlap = true;
    let row1SearchGapPx = 0;
    if (leftBlock && row1Search) {
      const leftRect = leftBlock.getBoundingClientRect();
      const searchRect = row1Search.getBoundingClientRect();
      if (searchRect.width > 0 && searchRect.height > 0 && leftRect.width > 0) {
        row1SearchGapPx = Number((searchRect.left - leftRect.right).toFixed(1));
        row1NoOverlap =
          searchRect.left >= leftRect.right - 1 || searchRect.top >= leftRect.bottom - 1;
      }
    }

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
      noRainbowAurora,
      studioSpotlightActive,
      noAside,
      asideCount,
      singleBottomDock,
      dockCount,
      capsuleAligned,
      capsuleDeltaPx: Number(capsuleDeltaPx.toFixed(1)),
      glassCards,
      cardCount,
      liquidGlassChrome,
      threeTrailingShapes,
      isolatedBackOk,
      slimSliders,
      maxHorizontalTrackHeight: Number(maxHorizontalTrackHeight.toFixed(1)),
      verticalEqSliders,
      verticalTrackCount: verticalTracks.length,
      spatialLeaders,
      leaderPathCount,
      leaderCircleCount,
      dockNoOverlap,
      kbdNoClip,
      row1NoOverlap,
      row1SearchGapPx,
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
  if (!metrics.noRainbowAurora) failedChecks.push("rainbowAurora(::before!=none)");
  if (!metrics.studioSpotlightActive) failedChecks.push("studioSpotlight");
  if (!metrics.noAside) failedChecks.push(`aside(${metrics.asideCount})`);
  if (!metrics.singleBottomDock) failedChecks.push(`dockCount(${metrics.dockCount})`);
  if (!metrics.capsuleAligned)
    failedChecks.push(`capsuleAligned(delta=${metrics.capsuleDeltaPx}px)`);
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
  if (!metrics.row1NoOverlap) failedChecks.push(`row1Overlap(gap=${metrics.row1SearchGapPx}px)`);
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
  const serverChild = await ensurePreviewServer(TARGET_URL);
  const executablePath = existsSync(CHROME_PATH) ? CHROME_PATH : undefined;
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const results = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const stitchPage = await browser.newPage({ viewport: { width: 1920, height: 680 } });

    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });

    await injectFullSuiteE2eMocks(page);
    await page.goto(TARGET_URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(450);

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

    const clickTopNav = async (labelPattern) => {
      await page.getByRole("button", { name: labelPattern }).first().click();
    };

    // 1.1 Donanım Dark & Light (wait for full 9-device virtual preview seed)
    await page.getByText(/9 mantıksal cihaz bağlı/i).waitFor({ timeout: 5000 });
    await page.waitForTimeout(250);
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "1-1-donanim-dark",
      opts: {
        requireSpotlight: false,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: false,
        requireMatteHomeCards: true,
        requireIsolatedBack: false,
      },
      results,
    });

    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .first()
      .click();
    await page
      .getByRole("button", { name: /^Açık$/i })
      .first()
      .click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "1-1-donanim-light",
      opts: {
        requireSpotlight: false,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: false,
        requireMatteHomeCards: true,
        requireIsolatedBack: false,
      },
      results,
    });
    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .first()
      .click();
    await page
      .getByRole("button", { name: /^Koyu$/i })
      .first()
      .click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);

    // 1.2 WebHID Eşleştirme
    await page
      .getByRole("button", { name: /Yeni Cihaz Bağla|WebHID Cihaz Eşleştir/i })
      .first()
      .click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "1-2-webhid-eslestirme",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
        requireIsolatedBack: true,
      },
      results,
    });
    await page.locator('[data-isolated-back="true"]').first().click();
    await page.waitForTimeout(150);

    // 1.3 Prism 3D RGB
    await clickTopNav(/^Prism$/i);
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "1-3-prism-3d-rgb",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // 1.4 Sistem Ayarları
    await clickTopNav(/^Ayarlar$/i);
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "1-4-sistem-ayarlari",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
        maxHeaderHeight: 112,
        maxDocHeight: 1080,
      },
      results,
    });

    // 2.1 - 2.4 Sonar Studio (Mikser, Oyun, Sohbet, Mikrofon)
    await clickTopNav(/^Sonar$/i);
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "2-1-sonar-mikser",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Oyun$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "2-2-sonar-oyun",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Sohbet$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "2-3-sonar-sohbet",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Mikrofon$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "2-4-sonar-mikrofon",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // Back to Donanım -> 3.1 - 3.3 Aerox 3 Wireless Gen 2
    await clickTopNav(/^Donanım$/i);
    await page.getByRole("button", { name: /Aerox 3 Wireless Gen 2 — Düzenle/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "3-1-aerox3-ayarlar",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Gelişmiş$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "3-2-aerox3-gelismis",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Aydınlatma$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "3-3-aerox3-aydinlatma",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // 4.1 - 4.2 Aerox 5 Wireless
    await selectDeviceByText(/Aerox 5/i);
    await page.getByRole("tab", { name: /^Ayarlar$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "4-1-aerox5-ayarlar",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Aydınlatma$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "4-2-aerox5-aydinlatma",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // 5.1 - 5.5 Apex Pro TKL Wireless Gen 3 (ISO UK)
    await selectDeviceByText(/Apex Pro TKL/i);
    await page.getByRole("tab", { name: /^Tuş Atamaları$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "5-1-apex-tus-atamalari",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Aktivasyon$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "5-2-apex-aktivasyon",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Çift Aktivasyon$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "5-3-apex-cift-aktivasyon",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Meta Atamaları$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "5-4-apex-meta-atamalari",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^OLED ve Ayarlar$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "5-5-apex-oled-ayarlar",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // 6.1 - 6.2 Arctis Nova Pro Wireless
    await selectDeviceByText(/Arctis Nova Pro/i);
    await page.getByRole("tab", { name: /^Ses$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "6-1-novapro-ses",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: true,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Ayarlar$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "6-2-novapro-ayarlar",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // 7.1 - 7.2 Arena 9
    await selectDeviceByText(/Arena 9/i);
    await page.getByRole("tab", { name: /^Ayarlar$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "7-1-arena9-ayarlar",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: true,
        requireSpatialLeaders: true,
      },
      results,
    });

    await page.getByRole("tab", { name: /^Aydınlatma$/i }).click();
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "7-2-arena9-aydinlatma",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: false,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });

    // 8.1 QcK Prism Cloth XL
    await selectDeviceByText(/QcK Prism/i);
    await captureAndVerifyView({
      page,
      stitchPage,
      errors,
      viewId: "8-1-qck-prism-rgb",
      opts: {
        requireSpotlight: true,
        requireSlimSliders: true,
        requireVerticalEq: false,
        requireSpatialLeaders: true,
      },
      results,
    });
  } finally {
    await browser.close();
    stopPreviewServer(serverChild);
  }

  const reportPath = path.join(OUT_DIR, "report.json");
  writeFileSync(reportPath, `${JSON.stringify({ target: TARGET_URL, results }, null, 2)}\n`);

  const failed = results.filter((r) => !r.passed);
  console.log(`\n[visual] Summary: ${results.length - failed.length}/${results.length} passed.`);
  console.log(`[visual] Side-by-side comparisons: ${OUT_DIR}`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

await main();
