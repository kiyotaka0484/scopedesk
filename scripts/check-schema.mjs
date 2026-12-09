import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const normalize = (content) => content.replaceAll("\r\n", "\n");

function assertPairMatches(baseRel, targetRel) {
  const baseText = normalize(readFileSync(path.join(root, baseRel), "utf8"));
  const targetText = normalize(readFileSync(path.join(root, targetRel), "utf8"));

  if (baseText !== targetText) {
    const baseLines = baseText.split("\n");
    const targetLines = targetText.split("\n");
    const max = Math.max(baseLines.length, targetLines.length);
    for (let i = 0; i < max; i += 1) {
      if (baseLines[i] !== targetLines[i]) {
        console.error(
          `SQL mismatch between ${baseRel} and ${targetRel} at line ${i + 1}:\n` +
            `  ${baseRel}:   ${baseLines[i] ?? "<EOF>"}\n` +
            `  ${targetRel}: ${targetLines[i] ?? "<EOF>"}`,
        );
        process.exit(1);
      }
    }
    process.exit(1);
  }

  return baseText.split("\n").length;
}

const schemaLines = assertPairMatches("supabase/schema.sql", "supabase/migrations/0001_init.sql");
assertPairMatches("supabase/schema.sql", "database/schema.sql");
const seedLines = assertPairMatches("supabase/seed.sql", "database/seed.sql");

process.stdout.write(
  `OK: supabase/schema.sql, supabase/migrations/0001_init.sql, and database/schema.sql match (${schemaLines} lines); supabase/seed.sql and database/seed.sql match (${seedLines} lines).\n`,
);
