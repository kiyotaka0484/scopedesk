import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { isForbiddenPath, scanTextForSecrets } from "@/scripts/lib/archive-rules.mjs";
import { buildReproducibleZipBuffer, parseZipBuffer } from "@/scripts/lib/zip-io.mjs";

describe("Vibe96 submission packaging rules & reproducible ZIP", () => {
  it("blocks forbidden artifacts while explicitly allowing .env.example", () => {
    expect(isForbiddenPath(".env.example")).toBe(false);
    expect(isForbiddenPath("README.md")).toBe(false);
    expect(isForbiddenPath("database/schema.sql")).toBe(false);

    expect(isForbiddenPath(".env")).toBe(true);
    expect(isForbiddenPath(".env.local")).toBe(true);
    expect(isForbiddenPath(".git/HEAD")).toBe(true);
    expect(isForbiddenPath("node_modules/next/package.json")).toBe(true);
    expect(isForbiddenPath(".next/BUILD_ID")).toBe(true);
    expect(isForbiddenPath("test-results/trace.zip")).toBe(true);
    expect(isForbiddenPath("playwright-report/index.html")).toBe(true);
    expect(isForbiddenPath("ScopeDesk-v1.6.0.zip")).toBe(true);
    expect(isForbiddenPath("ScopeDesk-v1.6.0.zip.sha256")).toBe(true);
    expect(isForbiddenPath("certs/private.pem")).toBe(true);
  });

  it("detects live credentials while permitting placeholder .env.example values", () => {
    const safeSample = [
      "STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key",
      "STRIPE_WEBHOOK_SECRET=whsec_your_stripe_webhook_secret",
      "RESEND_API_KEY=re_your_resend_api_key",
    ].join("\n");
    expect(scanTextForSecrets(".env.example", safeSample)).toEqual([]);

    const fakeLiveStripe = ["sk", "live", "AbCdEf1234567890GhIj"].join("_");
    const fakeJwt = ["eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9", "payload1234567890", "sig1234567890"].join(
      ".",
    );
    const fakePg = ["postgresql://", "admin", ":", "s3cr3tpass", "@db.example.com:5432/app"].join("");

    expect(scanTextForSecrets("src/config.ts", `const k = "${fakeLiveStripe}";`)).toHaveLength(1);
    expect(scanTextForSecrets("src/config.ts", `const t = "${fakeJwt}";`)).toHaveLength(1);
    expect(scanTextForSecrets("src/config.ts", `const db = "${fakePg}";`)).toHaveLength(1);
  });

  it("produces bit-for-bit reproducible ZIP buffers with verified CRC-32 entries", () => {
    const entriesA = [
      { name: "ScopeDesk/README.md", content: Buffer.from("# ScopeDesk\n", "utf8") },
      { name: "ScopeDesk/database/schema.sql", content: Buffer.from("select 1;\n", "utf8") },
    ];
    const entriesB = [...entriesA].reverse();

    const bufA = buildReproducibleZipBuffer(entriesA);
    const bufB = buildReproducibleZipBuffer(entriesB);

    const hashA = createHash("sha256").update(bufA).digest("hex");
    const hashB = createHash("sha256").update(bufB).digest("hex");
    expect(hashA).toBe(hashB);

    const parsed = parseZipBuffer(bufA);
    expect(parsed.map((e) => e.name)).toEqual([
      "ScopeDesk/database/schema.sql",
      "ScopeDesk/README.md",
    ]);
    expect(parsed[0]?.content.toString("utf8")).toBe("select 1;\n");
    expect(parsed[1]?.content.toString("utf8")).toBe("# ScopeDesk\n");
  });
});
