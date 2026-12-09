import { describe, expect, it } from "vitest";

import { buildCspHeader } from "@/lib/security/csp";

describe("buildCspHeader", () => {
  it("omits unsafe-eval in production while keeping required directives", () => {
    const header = buildCspHeader({
      isDev: false,
      isHttps: true,
      supabaseUrl: "https://myproject.supabase.co",
    });

    expect(header).toContain("default-src 'self'");
    expect(header).toContain("script-src 'self' 'unsafe-inline';");
    expect(header).not.toContain("'unsafe-eval'");
    expect(header).toContain("style-src 'self' 'unsafe-inline'");
    expect(header).toContain("font-src 'self' data:");
    expect(header).toContain("https://api.stripe.com");
    expect(header).toContain("https://checkout.stripe.com");
    expect(header).toContain("https://myproject.supabase.co");
    expect(header).toContain("wss://myproject.supabase.co");
    expect(header).toContain("upgrade-insecure-requests");
  });

  it("includes unsafe-eval only in development and omits upgrade-insecure-requests on HTTP", () => {
    const devHttp = buildCspHeader({
      isDev: true,
      isHttps: false,
    });

    expect(devHttp).toContain("'unsafe-eval'");
    expect(devHttp).not.toContain("upgrade-insecure-requests");

    const prodHttp = buildCspHeader({
      isDev: false,
      isHttps: false,
    });
    expect(prodHttp).not.toContain("'unsafe-eval'");
    expect(prodHttp).not.toContain("upgrade-insecure-requests");
  });

  it("supports custom local Supabase URLs with ws origin", () => {
    const header = buildCspHeader({
      isDev: false,
      isHttps: false,
      supabaseUrl: "http://127.0.0.1:54321",
    });

    expect(header).toContain("http://127.0.0.1:54321");
    expect(header).toContain("ws://127.0.0.1:54321");
  });
});
