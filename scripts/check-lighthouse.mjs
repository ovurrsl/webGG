import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import lighthouse from "lighthouse";

const PREVIEW_URL = "http://localhost:4174/";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function waitForHttpOk(url, timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until preview binds
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server at ${url} did not respond within ${timeoutMs} ms.`);
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close();
        reject(new Error("Could not allocate free debugging port."));
        return;
      }
      const port = addr.port;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForCdpReady(port, timeoutMs = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Chrome CDP port ${port} did not open within ${timeoutMs} ms.`);
}

function killProcessTree(proc) {
  if (!proc?.pid) return;
  if (process.platform === "win32") {
    try {
      execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: "ignore" });
    } catch {
      proc.kill();
    }
  } else {
    proc.kill();
  }
}

async function main() {
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Google Chrome binary not found at ${CHROME_PATH}`);
  }

  const previewProc = spawn("pnpm", ["--filter", "@webgg/web", "preview"], {
    stdio: "pipe",
    shell: true,
    cwd: process.cwd(),
  });

  const debugPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "webgg-lh-"));
  let chromeProc = null;

  try {
    await waitForHttpOk(PREVIEW_URL, 25_000);

    chromeProc = spawn(
      CHROME_PATH,
      [
        `--remote-debugging-port=${debugPort}`,
        `--user-data-dir=${userDataDir}`,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "about:blank",
      ],
      { stdio: "ignore" },
    );

    await waitForCdpReady(debugPort, 15_000);

    const runnerResult = await lighthouse(PREVIEW_URL, {
      port: debugPort,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility"],
    });

    if (!runnerResult?.lhr) {
      throw new Error("Lighthouse returned no report.");
    }

    const perf = Math.round((runnerResult.lhr.categories.performance?.score ?? 0) * 100);
    const a11y = Math.round((runnerResult.lhr.categories.accessibility?.score ?? 0) * 100);

    console.log(`[Lighthouse] Performance: ${perf}/100 | Accessibility: ${a11y}/100`);

    if (perf < 90 || a11y < 90) {
      throw new Error(
        `Lighthouse gate FAILED: expected Performance >= 90 and Accessibility >= 90 (got ${perf}, ${a11y}).`,
      );
    }
    console.log("[Lighthouse] PASSED — Both Performance and Accessibility >= 90.");
  } finally {
    killProcessTree(chromeProc);
    killProcessTree(previewProc);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore locked temp file on Windows exit
    }
  }
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
