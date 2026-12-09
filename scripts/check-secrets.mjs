import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SECRET_PATTERNS = [
  { name: "Private Key Block", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "GitHub Token", regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: "Google API Key", regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  {
    name: "Generic Bearer / Secret Assignment",
    regex: /(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*["'][A-Za-z0-9_\-.]{20,}["']/i,
  },
];

const IGNORED_FILES = new Set(["scripts/check-secrets.mjs", "pnpm-lock.yaml"]);

let trackedFiles = [];
try {
  const output = execSync("git ls-files", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  trackedFiles = output ? output.split(/\r?\n/).filter(Boolean) : [];
} catch (err) {
  const detail = err instanceof Error ? err.message : String(err);
  console.error(`[Secret Scan] FAILED — Unable to list git-tracked files: ${detail}`);
  process.exit(1);
}

const findings = [];
for (const file of trackedFiles) {
  if (IGNORED_FILES.has(file)) continue;
  if (/\.(png|jpg|jpeg|gif|ico|webp|woff2?|bin|pdf)$/i.test(file)) continue;
  let content;
  try {
    content = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.regex.test(content)) {
      findings.push({ file, rule: pattern.name });
    }
  }
}

console.log(`[Secret Scan] Scanned ${trackedFiles.length} git-tracked files.`);
if (findings.length > 0) {
  console.error("[Secret Scan] FAILED — Potential secrets detected:");
  for (const f of findings) {
    console.error(`  - ${f.file}: ${f.rule}`);
  }
  process.exit(1);
}

console.log("[Secret Scan] PASSED — Zero leaked secrets found.");
