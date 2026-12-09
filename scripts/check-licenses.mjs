import { execSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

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

/** Strictly permissive SPDX exceptions allowed after `WITH`. */
export const ALLOWED_SPDX_EXCEPTIONS = new Set(["LLVM-exception"]);

const FORBIDDEN_PATTERNS = [/\bA?GPL\b/i, /\bLGPL\b/i, /\bSSPL\b/i, /\bEUPL\b/i];

export function tokenizeSpdx(expr) {
  if (typeof expr !== "string") return null;
  const tokens = [];
  const regex = /\(|\)|\bAND\b|\bOR\b|\bWITH\b|[A-Za-z0-9.\-+]+/gi;
  let lastIndex = 0;
  for (const match of expr.matchAll(regex)) {
    const index = match.index ?? 0;
    const gap = expr.slice(lastIndex, index);
    if (!/^\s*$/.test(gap)) {
      return null;
    }
    tokens.push(match[0]);
    lastIndex = index + match[0].length;
  }
  const trailing = expr.slice(lastIndex);
  if (!/^\s*$/.test(trailing)) {
    return null;
  }
  return tokens;
}

class SpdxSyntaxError extends Error {}

/**
 * Recursive-descent SPDX boolean evaluator respecting parentheses, `WITH` exception allowlist,
 * and `AND` > `OR` precedence.
 * Example: `(MIT OR Apache-2.0) AND PROPRIETARY-FOO` evaluates to `false`.
 */
export function isLicenseExpressionAllowed(
  expr,
  allowedTokens,
  allowedExceptions = ALLOWED_SPDX_EXCEPTIONS,
) {
  if (!expr || typeof expr !== "string") return false;
  for (const forbidden of FORBIDDEN_PATTERNS) {
    if (forbidden.test(expr)) return false;
  }

  const tokens = tokenizeSpdx(expr);
  if (!tokens || tokens.length === 0) return false;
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
    if (pos >= tokens.length) {
      throw new SpdxSyntaxError("Unexpected end of SPDX expression");
    }
    const tok = tokens[pos];
    if (tok === "(") {
      pos++;
      const val = parseOr();
      if (pos >= tokens.length || tokens[pos] !== ")") {
        throw new SpdxSyntaxError("Unclosed parenthesis in SPDX expression");
      }
      pos++;
      return val;
    }
    if (tok === ")" || /^(AND|OR|WITH)$/i.test(tok)) {
      throw new SpdxSyntaxError(`Unexpected token "${tok}" in SPDX expression`);
    }
    pos++;
    const baseAllowed = allowedTokens.has(tok);
    // Optional `WITH <exception>` suffix (must match approved permissive exception allowlist)
    if (pos < tokens.length && tokens[pos].toUpperCase() === "WITH") {
      pos++;
      if (pos >= tokens.length) {
        throw new SpdxSyntaxError("Missing exception after WITH");
      }
      const exceptionTok = tokens[pos];
      if (exceptionTok === "(" || exceptionTok === ")" || /^(AND|OR|WITH)$/i.test(exceptionTok)) {
        throw new SpdxSyntaxError(`Invalid exception token "${exceptionTok}" after WITH`);
      }
      pos++;
      return baseAllowed && allowedExceptions.has(exceptionTok);
    }
    return baseAllowed;
  }

  try {
    const result = parseOr();
    return pos === tokens.length && result;
  } catch (err) {
    if (err instanceof SpdxSyntaxError) {
      return false;
    }
    throw err;
  }
}

function isInternalWorkspacePackage(name) {
  return typeof name === "string" && name.startsWith("@webgg/");
}

export function auditLicenseData(label, data, allowedTokens) {
  const violations = [];
  let totalPackages = 0;

  for (const [licenseKey, entries] of Object.entries(data)) {
    const list = Array.isArray(entries) ? entries : [];
    totalPackages += list.length;
    if (isLicenseExpressionAllowed(licenseKey, allowedTokens)) {
      continue;
    }
    for (const pkg of list) {
      const name = pkg?.name ?? "unknown";
      // Restrict UNLICENSED strictly to internal @webgg/* workspace packages
      if (licenseKey === "UNLICENSED" && isInternalWorkspacePackage(name)) {
        continue;
      }
      violations.push({
        scope: label,
        name,
        license: licenseKey,
      });
    }
  }

  return { totalPackages, violations };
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
  return auditLicenseData(label, queryLicenses(flag), allowedTokens);
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  // Quick built-in self-test proving SPDX precedence and UNLICENSED gating are enforced
  if (
    isLicenseExpressionAllowed("(MIT OR Apache-2.0) AND PROPRIETARY-FOO", PROD_ALLOWED_TOKENS) ||
    isLicenseExpressionAllowed("UNLICENSED", PROD_ALLOWED_TOKENS) ||
    isLicenseExpressionAllowed("(MIT OR )", PROD_ALLOWED_TOKENS)
  ) {
    console.error("[SCA Licenses] INTERNAL ERROR — SPDX policy self-test failed.");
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
