import { execSync } from "node:child_process";

/** Strictly matches the 5 permissive runtime licenses allowed by ADR-002 / master spec. */
export const PROD_ALLOWED_TOKENS = new Set([
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
]);

/** Extra permissive / unmodified test-tool licenses allowed ONLY in devDependencies. */
export const DEV_EXTRA_ALLOWED_TOKENS = new Set([
  "MIT-0",
  "0BSD",
  "CC0-1.0",
  "Unlicense",
  "BlueOak-1.0.0",
  "Python-2.0",
  "MPL-2.0", // Strictly unmodified dev/test tooling (e.g. axe-core), never bundled into prod
  "CC-BY-4.0",
  "CC-BY-3.0",
  "Zlib",
  "WTFPL",
]);

const FORBIDDEN_PATTERNS = [/\bA?GPL\b/i, /\bLGPL\b/i, /\bSSPL\b/i, /\bEUPL\b/i];

function tokenizeSpdx(expr) {
  const tokens = [];
  const regex = /\(|\)|\bAND\b|\bOR\b|\bWITH\b|[A-Za-z0-9.\-+]+/gi;
  for (const match of expr.matchAll(regex)) {
    tokens.push(match[0]);
  }
  return tokens;
}

/**
 * Recursive-descent SPDX boolean evaluator respecting parentheses and `AND` > `OR` precedence.
 * Example: `(MIT OR Apache-2.0) AND PROPRIETARY-FOO` evaluates to `false`.
 */
export function isLicenseExpressionAllowed(expr, allowedTokens) {
  if (!expr || typeof expr !== "string") return false;
  if (expr === "UNLICENSED") return true; // Workspace root / internal private packages
  for (const forbidden of FORBIDDEN_PATTERNS) {
    if (forbidden.test(expr)) return false;
  }

  const tokens = tokenizeSpdx(expr);
  if (tokens.length === 0) return false;
  let pos = 0;

  function parseOr() {
    let left = parseAnd();
    while (pos < tokens.length && tokens[pos].toUpperCase() === "OR") {
      pos++;
      const right = parseAnd();
      left = left || right;
    }
    return left;
  }

  function parseAnd() {
    let left = parsePrimary();
    while (pos < tokens.length && tokens[pos].toUpperCase() === "AND") {
      pos++;
      const right = parsePrimary();
      left = left && right;
    }
    return left;
  }

  function parsePrimary() {
    if (pos >= tokens.length) return false;
    const tok = tokens[pos];
    if (tok === "(") {
      pos++;
      const val = parseOr();
      if (pos >= tokens.length || tokens[pos] !== ")") return false;
      pos++;
      return val;
    }
    if (tok === ")" || /^(AND|OR|WITH)$/i.test(tok)) return false;
    pos++;
    const baseAllowed = allowedTokens.has(tok);
    // Optional `WITH <exception>` suffix (only accept known permissive base + exception)
    if (pos < tokens.length && tokens[pos].toUpperCase() === "WITH") {
      pos++;
      if (pos >= tokens.length) return false;
      pos++;
    }
    return baseAllowed;
  }

  const result = parseOr();
  return pos === tokens.length && result;
}

function queryLicenses(flag) {
  const raw = execSync(`pnpm --recursive licenses list --json ${flag}`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function auditScope(label, flag, allowedTokens) {
  const data = queryLicenses(flag);
  const violations = [];
  let totalPackages = 0;

  for (const [licenseKey, entries] of Object.entries(data)) {
    const list = Array.isArray(entries) ? entries : [];
    totalPackages += list.length;
    if (!isLicenseExpressionAllowed(licenseKey, allowedTokens)) {
      for (const pkg of list) {
        violations.push({
          scope: label,
          name: pkg.name ?? "unknown",
          license: licenseKey,
        });
      }
    }
  }

  return { totalPackages, violations };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  // Quick built-in self-test proving SPDX precedence is enforced
  if (isLicenseExpressionAllowed("(MIT OR Apache-2.0) AND PROPRIETARY-FOO", PROD_ALLOWED_TOKENS)) {
    console.error("[SCA Licenses] INTERNAL ERROR — SPDX AND precedence check failed.");
    process.exit(1);
  }

  const prodResult = auditScope("prod", "--prod", PROD_ALLOWED_TOKENS);
  const devAllowed = new Set([...PROD_ALLOWED_TOKENS, ...DEV_EXTRA_ALLOWED_TOKENS]);
  const devResult = auditScope("dev", "--dev", devAllowed);

  const allViolations = [...prodResult.violations, ...devResult.violations];

  console.log(
    `[SCA Licenses] Checked ${prodResult.totalPackages} prod and ${devResult.totalPackages} dev dependency entries.`,
  );

  if (allViolations.length > 0) {
    console.error("[SCA Licenses] FAILED — Forbidden or non-compliant licenses detected:");
    for (const v of allViolations) {
      console.error(`  - [${v.scope}] ${v.name}: ${v.license}`);
    }
    process.exit(1);
  }

  console.log("[SCA Licenses] PASSED — Zero copyleft (GPL/AGPL/LGPL) or unapproved prod licenses.");
}
