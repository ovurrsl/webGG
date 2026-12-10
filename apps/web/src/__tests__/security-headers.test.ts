import { describe, expect, it } from "vitest";
import { buildSecurityHeaders } from "../../../../config/security-headers.mjs";
import rawHtmlFile from "../../index.html?raw";
import rawHeadersFile from "../../public/_headers?raw";

function parseStaticHeadersFile(raw: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line === "/*" || line.startsWith("#")) continue;
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const name = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    parsed[name] = value;
  }
  return parsed;
}

describe("@webgg/web OWASP security headers & CSP parity", () => {
  it("matches buildSecurityHeaders({ isDev: false }) across public/_headers with strict script-src and HeroUI-compatible style-src", () => {
    const expected = buildSecurityHeaders({ isDev: false });
    const actual = parseStaticHeadersFile(rawHeadersFile);

    expect(actual).toEqual(expected);
    expect(actual["Content-Security-Policy"]).toContain("script-src 'self'");
    expect(actual["Content-Security-Policy"]).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(actual["Content-Security-Policy"]).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("index.html contains zero inline scripts or inline style attributes", () => {
    expect(rawHtmlFile).not.toMatch(/\sstyle=/i);
    const scripts = [...rawHtmlFile.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    for (const m of scripts) {
      expect((m[1] ?? "").trim()).toBe("");
    }
  });
});
