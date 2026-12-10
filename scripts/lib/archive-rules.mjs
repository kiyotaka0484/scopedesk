import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

export const ARCHIVE_PREFIX = "ScopeDesk/";

export const FORBIDDEN_PATH_PATTERNS = [
  /(^|\/)\.env(\..+)?$/i, // except .env.example handled explicitly
  /(^|\/)node_modules(\/|$)/i,
  /(^|\/)\.next(\/|$)/i,
  /(^|\/)\.git(\/|$)/i,
  /(^|\/)\.turbo(\/|$)/i,
  /(^|\/)\.cache(\/|$)/i,
  /(^|\/)out(\/|$)/i,
  /(^|\/)dist(\/|$)/i,
  /(^|\/)build(\/|$)/i,
  /(^|\/)test-results(\/|$)/i,
  /(^|\/)playwright-report(\/|$)/i,
  /(^|\/)coverage(\/|$)/i,
  /(^|\/)\.vercel(\/|$)/i,
  /(^|\/)next-env\.d\.ts$/i,
  /(^|\/)\.DS_Store$/i,
  /(^|\/)(?:npm|yarn|pnpm)-debug\.log.*$/i,
  /\.tsbuildinfo$/i,
  /\.zip$/i,
  /\.sha256$/i,
  /\.pem$/i,
  /\.key$/i,
];

export const SECRET_PATTERNS = [
  { name: "Stripe live key", regex: /\bsk_live_[A-Za-z0-9]{16,}\b/ },
  { name: "Stripe test key", regex: /\bsk_test_(?!your_stripe_secret_key)[A-Za-z0-9]{16,}\b/ },
  {
    name: "Stripe webhook secret",
    regex: /\bwhsec_(?!your_stripe_webhook_secret)[A-Za-z0-9]{16,}\b/,
  },
  { name: "Resend API key", regex: /\bre_(?!your_resend_api_key)[A-Za-z0-9]{20,}\b/ },
  { name: "OpenAI project key", regex: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/ },
  { name: "Google AI API key", regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Supabase secret key", regex: /\bsb_secret_[A-Za-z0-9_-]{20,}\b/ },
  {
    name: "JWT token",
    regex: /\beyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  { name: "Private key block", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "Live Postgres URI", regex: /postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@[^\s]+/i },
  { name: "Live Redis URI", regex: /rediss?:\/\/[^:\s]*:[^@\s]+@[^\s]+/i },
];

export const REQUIRED_ARCHIVE_FILES = [
  "README.md",
  "HowToSetup.md",
  "AGENTS.md",
  "CHANGELOG.md",
  "LICENSE",
  "LICENSE-NOTE.md",
  "SECURITY.md",
  ".env.example",
  ".nvmrc",
  "package.json",
  "package-lock.json",
  "Dockerfile",
  ".dockerignore",
  "docker-compose.yml",
  "next.config.ts",
  "tsconfig.json",
  "proxy.ts",
  "instrumentation.ts",
  "database/schema.sql",
  "database/seed.sql",
  "supabase/schema.sql",
  "supabase/migrations/0001_init.sql",
  "supabase/seed.sql",
  "docs/ARCHITECTURE.md",
  "docs/DATABASE.md",
  "app/page.tsx",
  "app/dashboard/actions.ts",
];

export function normalizeArchiveRelPath(relPath) {
  return relPath.replaceAll("\\", "/").replace(/^\.\//, "");
}

export function isForbiddenPath(relPath) {
  const normalized = normalizeArchiveRelPath(relPath);
  if (normalized === ".env.example") return false;
  return FORBIDDEN_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isBinaryOrLockfile(relPath) {
  const normalized = normalizeArchiveRelPath(relPath);
  return (
    normalized === "package-lock.json" ||
    /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf)$/i.test(normalized)
  );
}

export function scanTextForSecrets(relPath, content) {
  const normalized = normalizeArchiveRelPath(relPath);
  if (isBinaryOrLockfile(normalized)) return [];
  const findings = [];
  for (const { name, regex } of SECRET_PATTERNS) {
    if (regex.test(content)) {
      findings.push(`${normalized} (${name})`);
    }
  }
  return findings;
}

const WALK_SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  ".next",
  ".turbo",
  ".cache",
  ".vercel",
  "out",
  "dist",
  "build",
  "coverage",
  "test-results",
  "playwright-report",
]);

function walkDirectoryFiles(rootDir, currentDir = rootDir, acc = []) {
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (WALK_SKIP_DIRS.has(entry.name)) continue;
      walkDirectoryFiles(rootDir, full, acc);
    } else if (entry.isFile()) {
      acc.push(normalizeArchiveRelPath(path.relative(rootDir, full)));
    }
  }
  return acc;
}

/**
 * Lists clean candidate repository files. Uses Git index + non-ignored untracked
 * files when inside a Git repository, or walks the directory tree when run from
 * an extracted clean archive without `.git`.
 */
export function collectProjectFiles(rootDir, { fromHead = false } = {}) {
  const hasGit = existsSync(path.join(rootDir, ".git"));

  if (fromHead) {
    if (!hasGit) {
      throw new Error("--from-head requires a Git repository.");
    }
    return execFileSync("git", ["ls-tree", "-r", "--name-only", "-z", "HEAD"], {
      cwd: rootDir,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean)
      .map(normalizeArchiveRelPath)
      .sort((a, b) => a.localeCompare(b, "en"));
  }

  if (hasGit) {
    return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
      cwd: rootDir,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean)
      .map(normalizeArchiveRelPath)
      .filter((rel) => existsSync(path.join(rootDir, rel)) && statSync(path.join(rootDir, rel)).isFile())
      .sort((a, b) => a.localeCompare(b, "en"));
  }

  return walkDirectoryFiles(rootDir)
    .filter((rel) => !isForbiddenPath(rel))
    .sort((a, b) => a.localeCompare(b, "en"));
}
