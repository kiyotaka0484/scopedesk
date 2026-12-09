import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const schemaPath = path.join(root, "supabase", "schema.sql");
const migrationPath = path.join(root, "supabase", "migrations", "0001_init.sql");

const normalize = (content) => content.replaceAll("\r\n", "\n");

const schema = normalize(readFileSync(schemaPath, "utf8"));
const migration = normalize(readFileSync(migrationPath, "utf8"));

if (schema !== migration) {
  const schemaLines = schema.split("\n");
  const migrationLines = migration.split("\n");
  const max = Math.max(schemaLines.length, migrationLines.length);
  for (let i = 0; i < max; i += 1) {
    if (schemaLines[i] !== migrationLines[i]) {
      console.error(
        `Schema mismatch between supabase/schema.sql and supabase/migrations/0001_init.sql at line ${i + 1}:\n` +
          `  schema.sql:    ${schemaLines[i] ?? "<EOF>"}\n` +
          `  0001_init.sql: ${migrationLines[i] ?? "<EOF>"}`,
      );
      process.exit(1);
    }
  }
  process.exit(1);
}

process.stdout.write(
  `OK: supabase/schema.sql and supabase/migrations/0001_init.sql match (${schema.split("\n").length} lines).\n`,
);
