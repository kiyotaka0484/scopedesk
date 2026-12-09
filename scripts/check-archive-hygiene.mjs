import { readFileSync } from "node:fs";
import path from "node:path";

import {
  collectProjectFiles,
  isBinaryOrLockfile,
  isForbiddenPath,
  scanTextForSecrets,
} from "./lib/archive-rules.mjs";

const root = process.cwd();
const files = collectProjectFiles(root);

const pathViolations = [];
const secretViolations = [];

for (const relPath of files) {
  if (isForbiddenPath(relPath)) {
    pathViolations.push(relPath);
    continue;
  }

  if (isBinaryOrLockfile(relPath)) continue;

  const content = readFileSync(path.join(root, relPath), "utf8");
  secretViolations.push(...scanTextForSecrets(relPath, content));
}

if (pathViolations.length > 0 || secretViolations.length > 0) {
  if (pathViolations.length > 0) {
    console.error("Forbidden files present in repository file list:");
    for (const p of pathViolations) console.error(`  - ${p}`);
  }
  if (secretViolations.length > 0) {
    console.error("Potential credentials detected:");
    for (const s of secretViolations) console.error(`  - ${s}`);
  }
  process.exit(1);
}

process.stdout.write(
  `OK: archive hygiene passed (${files.length} files scanned; 0 forbidden artifacts, 0 credentials).\n`,
);
