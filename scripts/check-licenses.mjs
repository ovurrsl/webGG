import { execSync } from "node:child_process";

const PROD_ALLOWED_TOKENS = new Set([
  "MIT",
  "MIT-0",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "0BSD",
  "CC0-1.0",
  "Unlicense",
  "BlueOak-1.0.0",
  "Python-2.0",
]);

const DEV_EXTRA_ALLOWED_TOKENS = new Set([
  "MPL-2.0", // Strictly unmodified dev/test tooling (e.g. axe-core), never bundled into prod
  "CC-BY-4.0",
  "CC-BY-3.0",
  "Zlib",
  "WTFPL",
]);

const FORBIDDEN_PATTERNS = [/\bA?GPL\b/i, /\bLGPL\b/i, /\bSSPL\b/i, /\bEUPL\b/i];

function isLicenseExpressionAllowed(expr, allowedTokens) {
  if (!expr || typeof expr !== "string") return false;
  if (expr === "UNLICENSED") return true; // Workspace root / internal private packages
  for (const forbidden of FORBIDDEN_PATTERNS) {
    if (forbidden.test(expr)) return false;
  }
  const normalized = expr.replace(/[()]/g, " ");
  // If OR expression, at least one branch must be fully allowed
  const orBranches = normalized.split(/\s+OR\s+/i);
  for (const branch of orBranches) {
    const andTokens = branch
      .split(/\s+AND\s+/i)
      .map((t) => t.trim())
      .filter(Boolean);
    if (andTokens.length > 0 && andTokens.every((t) => allowedTokens.has(t))) {
      return true;
    }
  }
  return false;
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
