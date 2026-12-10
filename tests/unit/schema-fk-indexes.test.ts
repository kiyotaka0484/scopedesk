import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type ForeignKeyRef = {
  table: string;
  column: string;
  target: string;
};

/**
 * Parses `database/schema.sql` to extract every foreign key column and every
 * index/PK/unique leading column covering each table.
 */
function parseSchemaForeignKeysAndIndexes(sql: string) {
  const cleaned = sql.replace(/--[^\n]*/g, "");
  const foreignKeys: ForeignKeyRef[] = [];
  const leadingIndexedColumns = new Map<string, Set<string>>();

  const addIndexed = (table: string, column: string) => {
    const key = table.toLowerCase();
    if (!leadingIndexedColumns.has(key)) leadingIndexedColumns.set(key, new Set());
    leadingIndexedColumns.get(key)!.add(column.toLowerCase());
  };

  // 1. Parse CREATE TABLE blocks for inline PRIMARY KEY, UNIQUE, and REFERENCES columns
  const tableRegex = /create\s+table\s+if\s+not\s+exists\s+public\.(\w+)\s*\(([\s\S]*?)\n\);/gi;
  let tableMatch: RegExpExecArray | null;
  while ((tableMatch = tableRegex.exec(cleaned)) !== null) {
    const tableName = tableMatch[1].toLowerCase();
    const body = tableMatch[2];

    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim();
      if (!line || /^(constraint|primary|unique|check|foreign)\b/i.test(line)) continue;

      const colMatch = line.match(/^(\w+)\s+/);
      if (!colMatch) continue;
      const colName = colMatch[1].toLowerCase();

      if (/\bprimary\s+key\b/i.test(line) || /\bunique\b/i.test(line)) {
        addIndexed(tableName, colName);
      }

      const refMatch = line.match(/\breferences\s+([\w.]+\s*\([^)]+\))/i);
      if (refMatch) {
        foreignKeys.push({
          table: tableName,
          column: colName,
          target: refMatch[1].replace(/\s+/g, ""),
        });
      }
    }
  }

  // 2. Parse CREATE [UNIQUE] INDEX statements for leading column
  const indexRegex =
    /create\s+(?:unique\s+)?index\s+if\s+not\s+exists\s+\w+\s+on\s+public\.(\w+)\s*\(\s*(\w+)/gi;
  let idxMatch: RegExpExecArray | null;
  while ((idxMatch = indexRegex.exec(cleaned)) !== null) {
    addIndexed(idxMatch[1], idxMatch[2]);
  }

  return { foreignKeys, leadingIndexedColumns };
}

describe("database/schema.sql foreign key index coverage", () => {
  it("covers every foreign key column with an index or PK whose leading column is that column", () => {
    const schemaPath = path.join(process.cwd(), "database", "schema.sql");
    const sql = readFileSync(schemaPath, "utf8");
    const { foreignKeys, leadingIndexedColumns } = parseSchemaForeignKeysAndIndexes(sql);

    // Sanity check: ScopeDesk currently defines 7 FK columns across its tables
    expect(foreignKeys.length).toBeGreaterThanOrEqual(7);

    const uncovered = foreignKeys.filter((fk) => {
      const indexed = leadingIndexedColumns.get(fk.table);
      return !indexed || !indexed.has(fk.column);
    });

    expect(uncovered).toEqual([]);
  });
});
