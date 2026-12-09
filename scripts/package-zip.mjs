import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  ARCHIVE_PREFIX,
  collectProjectFiles,
  isBinaryOrLockfile,
  isForbiddenPath,
  REQUIRED_ARCHIVE_FILES,
  scanTextForSecrets,
} from "./lib/archive-rules.mjs";
import { createReproducibleZip, readZipArchive } from "./lib/zip-io.mjs";

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function normalizeSql(buf) {
  return buf.toString("utf8").replaceAll("\r\n", "\n");
}

function main() {
  const root = process.cwd();
  const args = process.argv.slice(2);
  const fromHead = args.includes("--from-head");
  const positional = args.filter((a) => !a.startsWith("--"));

  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const defaultOutName = `ScopeDesk-v${pkg.version}.zip`;
  const outName = positional[0] || defaultOutName;
  const outPath = path.resolve(root, outName);
  const checksumPath = `${outPath}.sha256`;

  // 1. Refuse to package if schema parity or archive hygiene fails.
  execFileSync(process.execPath, [path.join(root, "scripts", "check-schema.mjs")], {
    cwd: root,
    stdio: "inherit",
  });
  execFileSync(process.execPath, [path.join(root, "scripts", "check-archive-hygiene.mjs")], {
    cwd: root,
    stdio: "inherit",
  });

  // 2. Collect clean project files (excluding all forbidden paths/artifacts).
  const rawFiles = collectProjectFiles(root, { fromHead });
  const includedFiles = rawFiles.filter((rel) => !isForbiddenPath(rel));

  const zipEntries = includedFiles.map((rel) => {
    const content = fromHead
      ? execFileSync("git", ["show", `HEAD:${rel}`], { cwd: root })
      : readFileSync(path.join(root, rel));
    return {
      name: `${ARCHIVE_PREFIX}${rel}`,
      content,
    };
  });

  // 3. Create reproducible ZIP with ScopeDesk/ prefix.
  const zipBuffer = createReproducibleZip(zipEntries, outPath);

  // 4. Programmatically inspect and verify the created ZIP.
  const parsedEntries = readZipArchive(outPath);
  const byRelPath = new Map();

  for (const entry of parsedEntries) {
    if (!entry.name.startsWith(ARCHIVE_PREFIX)) {
      throw new Error(`Archive entry missing "${ARCHIVE_PREFIX}" prefix: ${entry.name}`);
    }
    if (entry.name.includes("\\") || entry.name.includes("..")) {
      throw new Error(`Unsafe archive path detected: ${entry.name}`);
    }

    const rel = entry.name.slice(ARCHIVE_PREFIX.length);
    if (isForbiddenPath(rel)) {
      throw new Error(`Forbidden file found inside ZIP: ${entry.name}`);
    }

    if (!isBinaryOrLockfile(rel)) {
      const secrets = scanTextForSecrets(rel, entry.content.toString("utf8"));
      if (secrets.length > 0) {
        throw new Error(`Credential detected inside ZIP: ${secrets.join(", ")}`);
      }
    }

    if (rel.startsWith("docs/screenshots/") && rel.endsWith(".png")) {
      if (entry.content.length < 5000 || !entry.content.subarray(0, 8).equals(PNG_MAGIC)) {
        throw new Error(`Invalid or empty screenshot PNG inside ZIP: ${entry.name}`);
      }
    }

    byRelPath.set(rel, entry);
  }

  const missingRequired = REQUIRED_ARCHIVE_FILES.filter((rel) => !byRelPath.has(rel));
  if (missingRequired.length > 0) {
    throw new Error(`ZIP is missing required files:\n  - ${missingRequired.join("\n  - ")}`);
  }

  // Verify database copies inside the ZIP match canonical Supabase SQL byte-for-byte.
  const dbSchema = normalizeSql(byRelPath.get("database/schema.sql").content);
  const supaSchema = normalizeSql(byRelPath.get("supabase/schema.sql").content);
  const migSchema = normalizeSql(byRelPath.get("supabase/migrations/0001_init.sql").content);
  if (dbSchema !== supaSchema || dbSchema !== migSchema) {
    throw new Error("ZIP database/schema.sql does not match canonical Supabase schema files.");
  }

  const dbSeed = normalizeSql(byRelPath.get("database/seed.sql").content);
  const supaSeed = normalizeSql(byRelPath.get("supabase/seed.sql").content);
  if (dbSeed !== supaSeed) {
    throw new Error("ZIP database/seed.sql does not match supabase/seed.sql.");
  }

  // 5. Compute and save SHA-256 checksum.
  const zipSha256 = sha256Hex(zipBuffer);
  const outBasename = path.basename(outPath);
  writeFileSync(checksumPath, `${zipSha256}  ${outBasename}\n`, "utf8");

  const screenshotFiles = [...byRelPath.keys()].filter(
    (rel) => rel.startsWith("docs/screenshots/") && rel.endsWith(".png"),
  );
  const sizeKb = (zipBuffer.length / 1024).toFixed(1);

  process.stdout.write(
    [
      `OK: created reproducible archive ${outBasename} (${sizeKb} KB, ${parsedEntries.length} files).`,
      `OK: verified ZIP integrity (CRC-32, "${ARCHIVE_PREFIX}" layout, ${REQUIRED_ARCHIVE_FILES.length} required files, 0 forbidden paths, 0 secrets, SQL parity, ${screenshotFiles.length} PNG screenshots).`,
      `SHA-256 (${outBasename}): ${zipSha256}`,
      `Checksum file: ${path.basename(checksumPath)}`,
      "",
    ].join("\n"),
  );
}

main();
