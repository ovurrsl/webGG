import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildSecurityHeaders } from "../../../../config/security-headers.mjs";
import {
  ALLOWED_SPDX_EXCEPTIONS,
  auditLicenseData,
  DEV_EXTRA_ALLOWED_TOKENS,
  isLicenseExpressionAllowed,
  PROD_ALLOWED_TOKENS,
  tokenizeSpdx,
} from "../../../../scripts/check-licenses.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

describe("Security scripts hardening (A5)", () => {
  it("rejects UNLICENSED in isLicenseExpressionAllowed and restricts UNLICENSED to @webgg/* in auditLicenseData", () => {
    expect(isLicenseExpressionAllowed("UNLICENSED", PROD_ALLOWED_TOKENS)).toBe(false);

    const audited = auditLicenseData(
      "prod",
      {
        MIT: [{ name: "zod" }],
        UNLICENSED: [{ name: "@webgg/core" }, { name: "third-party-closed-pkg" }],
      },
      PROD_ALLOWED_TOKENS,
    );

    expect(audited.totalPackages).toBe(3);
    expect(audited.violations).toEqual([
      {
        scope: "prod",
        name: "third-party-closed-pkg",
        license: "UNLICENSED",
      },
    ]);
  });

  it("enforces SPDX WITH exception allowlist, residual invalid chars, and boolean precedence", () => {
    expect(ALLOWED_SPDX_EXCEPTIONS.has("LLVM-exception")).toBe(true);

    // Valid SPDX expressions
    expect(isLicenseExpressionAllowed("Apache-2.0 WITH LLVM-exception", PROD_ALLOWED_TOKENS)).toBe(
      true,
    );
    expect(isLicenseExpressionAllowed("(MIT OR ISC)", PROD_ALLOWED_TOKENS)).toBe(true);
    expect(
      isLicenseExpressionAllowed(
        "(MIT OR Apache-2.0) AND BSD-3-Clause",
        new Set([...PROD_ALLOWED_TOKENS, ...DEV_EXTRA_ALLOWED_TOKENS]),
      ),
    ).toBe(true);

    // Unapproved WITH exception MUST fail
    expect(
      isLicenseExpressionAllowed("MIT WITH Proprietary-Restriction", PROD_ALLOWED_TOKENS),
    ).toBe(false);
    expect(isLicenseExpressionAllowed("MIT WITH", PROD_ALLOWED_TOKENS)).toBe(false);

    // Residual invalid characters MUST fail tokenization and expression check
    expect(tokenizeSpdx("MIT @#$%")).toBeNull();
    expect(isLicenseExpressionAllowed("MIT @#$%", PROD_ALLOWED_TOKENS)).toBe(false);
    expect(isLicenseExpressionAllowed("MIT/ISC", PROD_ALLOWED_TOKENS)).toBe(false);
    expect(isLicenseExpressionAllowed("MIT; Apache-2.0", PROD_ALLOWED_TOKENS)).toBe(false);

    // Copyleft and AND precedence MUST fail
    expect(isLicenseExpressionAllowed("(MIT OR Apache-2.0) AND GPL-3.0", PROD_ALLOWED_TOKENS)).toBe(
      false,
    );
    expect(
      isLicenseExpressionAllowed("(MIT OR Apache-2.0) AND PROPRIETARY-FOO", PROD_ALLOWED_TOKENS),
    ).toBe(false);
  });

  it("rejects malformed SPDX syntax even on the RHS of OR without short-circuiting to true", () => {
    const malformedExpressions = [
      "(MIT OR )",
      "MIT OR (PROPRIETARY",
      "MIT OR",
      "MIT WITH",
      "MIT OR MIT WITH",
      "MIT OR (MIT WITH)",
      "MIT OR ()",
      "MIT OR MIT AND",
      "(MIT AND )",
      "((MIT)",
      "(MIT))",
      "MIT WITH (LLVM-exception)",
    ];

    for (const expr of malformedExpressions) {
      expect(isLicenseExpressionAllowed(expr, PROD_ALLOWED_TOKENS), `expr="${expr}"`).toBe(false);
    }

    // Semantically valid OR where one branch is approved still succeeds
    expect(isLicenseExpressionAllowed("MIT OR PROPRIETARY-FOO", PROD_ALLOWED_TOKENS)).toBe(true);
    expect(isLicenseExpressionAllowed("(PROPRIETARY-FOO OR MIT)", PROD_ALLOWED_TOKENS)).toBe(true);
  });

  it("fails closed with exit code 1 when check-secrets.mjs cannot execute git ls-files", () => {
    const nonGitDir = mkdtempSync(path.join(os.tmpdir(), "webgg-nongit-"));
    try {
      const scriptPath = path.join(REPO_ROOT, "scripts", "check-secrets.mjs");
      const result = spawnSync(process.execPath, [scriptPath], {
        cwd: nonGitDir,
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      expect(`${result.stdout}\n${result.stderr}`).toMatch(/failed|git/i);
    } finally {
      rmSync(nonGitDir, { recursive: true, force: true });
    }
  });
});

describe("OWASP buildSecurityHeaders config hardening (A6)", () => {
  it("removes 'unsafe-inline' from prod style-src and script-src while keeping HSTS enabled", () => {
    const prod = buildSecurityHeaders({ isDev: false });
    const csp = prod["Content-Security-Policy"] ?? "";

    expect(csp).toContain("style-src 'self'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(prod["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains; preload");
    expect(prod["Permissions-Policy"]).toContain("hid=(self)");
    expect(prod["X-Frame-Options"]).toBe("DENY");
  });

  it("omits Strict-Transport-Security in dev mode and allows Vite HMR ws:/wss:", () => {
    const dev = buildSecurityHeaders({ isDev: true });
    const csp = dev["Content-Security-Policy"] ?? "";

    expect("Strict-Transport-Security" in dev).toBe(false);
    expect(csp).toContain("connect-src 'self' ws: wss:");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
  });
});
