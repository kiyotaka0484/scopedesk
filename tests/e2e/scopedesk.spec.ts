import { expect, test, type Page } from "@playwright/test";

function isRealEnvValue(val: string | undefined, placeholders: string[]) {
  const trimmed = val?.trim() ?? "";
  return trimmed.length > 0 && !placeholders.includes(trimmed);
}

const hasLiveSupabase =
  isRealEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL, [
    "https://your-project-id.supabase.co",
    "https://example.supabase.co",
  ]) &&
  isRealEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, [
    "your-supabase-anon-key",
    "test-anon-key",
  ]) &&
  isRealEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY, [
    "your-supabase-service-role-key",
  ]);

type PageIssueCollectors = {
  consoleErrors: string[];
  cspConsoleMessages: string[];
  pageErrors: string[];
  failedSameOriginRequests: string[];
  readDomViolations: () => Promise<string[]>;
};

async function attachIssueCollectors(page: Page, baseOrigin: string): Promise<PageIssueCollectors> {
  const consoleErrors: string[] = [];
  const cspConsoleMessages: string[] = [];
  const pageErrors: string[] = [];
  const failedSameOriginRequests: string[] = [];

  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      w.__cspViolations?.push(
        `${event.violatedDirective}: blocked ${event.blockedURI || "inline"} (${event.disposition})`,
      );
    });
  });

  page.on("console", (msg) => {
    const text = msg.text();
    if (/refused to|content security policy|\bcsp\b/i.test(text)) {
      cspConsoleMessages.push(`[${msg.type()}] ${text}`);
    }
    if (msg.type() === "error") {
      consoleErrors.push(text);
    }
  });

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  page.on("requestfailed", (req) => {
    const url = req.url();
    const errorText = req.failure()?.errorText ?? "failed";
    if (url.startsWith(baseOrigin) && errorText !== "net::ERR_ABORTED") {
      failedSameOriginRequests.push(`${req.method()} ${url} (${errorText})`);
    }
  });

  return {
    consoleErrors,
    cspConsoleMessages,
    pageErrors,
    failedSameOriginRequests,
    readDomViolations: () =>
      page.evaluate(() => {
        const w = window as unknown as { __cspViolations?: string[] };
        return w.__cspViolations ?? [];
      }),
  };
}

test.describe("ScopeDesk public & E2E flows", () => {
  test("no CSP violations on public pages and after demo login", async ({
    page,
    baseURL,
    context,
  }) => {
    const origin = baseURL ?? "http://127.0.0.1:3005";
    const collectors = await attachIssueCollectors(page, origin);

    const publicRoutes = ["/", "/login", "/signup"];
    for (const route of publicRoutes) {
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `${route} status`).toBe(200);

      const csp = response?.headers()["content-security-policy"] ?? "";
      expect(csp, `${route} must return Content-Security-Policy`).toContain("default-src 'self'");
      expect(csp, `${route} CSP must not include 'unsafe-eval'`).not.toContain("'unsafe-eval'");
    }

    // Verify Next.js hydration works on interactive landing preview tabs under the CSP
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: /2\. client approval/i }).click();
    await expect(page.getByText(/electronic scope sign-off/i)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /send proposals that lock scope and kill unpaid extras/i }),
    ).toBeVisible();

    if (hasLiveSupabase) {
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /enter demo workspace/i }).click();
      await page.waitForURL("**/dashboard");
      await page.waitForLoadState("networkidle");
      await expect(page.getByText(/demo sandbox — data resets automatically/i)).toBeVisible();

      const popupPromise = context.waitForEvent("page");
      await page.getByRole("link", { name: /try the client view/i }).click();
      const portalPage = await popupPromise;
      const portalCollectors = await attachIssueCollectors(portalPage, origin);
      await portalPage.waitForLoadState("networkidle");
      await expect(portalPage.getByRole("button", { name: /approve & lock scope/i })).toBeVisible();

      expect(portalCollectors.cspConsoleMessages).toEqual([]);
      expect(portalCollectors.consoleErrors).toEqual([]);
      expect(portalCollectors.pageErrors).toEqual([]);
      expect(portalCollectors.failedSameOriginRequests).toEqual([]);
      expect(await portalCollectors.readDomViolations()).toEqual([]);
      await portalPage.close();
    } else {
      test.info().annotations.push({
        type: "note",
        description:
          "Verified /, /login, and /signup in Chromium with 0 CSP violations; /dashboard and /p/[slug] require live Supabase env.",
      });
    }

    expect(collectors.cspConsoleMessages).toEqual([]);
    expect(collectors.consoleErrors).toEqual([]);
    expect(collectors.pageErrors).toEqual([]);
    expect(collectors.failedSameOriginRequests).toEqual([]);
    expect(await collectors.readDomViolations()).toEqual([]);
  });

  test("landing page renders with security headers", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    const headers = response?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");

    await expect(
      page.getByRole("heading", { name: /send proposals that lock scope and kill unpaid extras/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /try demo/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
  });

  test("login page renders email form and one-click demo sandbox", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByText(/sign in to scopedesk/i)).toBeVisible();
    await expect(page.getByLabel(/work email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^sign in$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /enter demo workspace/i })).toBeVisible();
  });

  test("demo sandbox -> AI fallback draft -> send -> client sign -> locked -> change order approve", async ({
    page,
    browser,
  }) => {
    test.skip(
      !hasLiveSupabase,
      "Skipped: requires live test Supabase credentials (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).",
    );

    await page.goto("/login");
    await page.getByRole("button", { name: /enter demo workspace/i }).click();
    await page.waitForURL("**/dashboard");

    await expect(page.getByText(/demo sandbox — data resets automatically/i)).toBeVisible();

    // Create new proposal with AI Scope Drafter (fallback mode)
    await page.goto("/dashboard/projects/new");
    await page.getByRole("button", { name: /ai scope drafter/i }).click();
    await page
      .getByLabel(/client email, call notes, or brief/i)
      .fill(
        "Client: E2E Test Studio. We need a website redesign with CMS and SEO around $10,000. Paid ads are out of scope.",
      );
    await page.getByRole("button", { name: /generate structured scope/i }).click();
    await page.getByRole("button", { name: /apply to proposal/i }).click();

    await page.getByRole("button", { name: /save as draft/i }).click();
    await page.waitForURL("**/dashboard/projects/*");

    // Send to client (draft -> sent)
    await page.getByRole("button", { name: /send to client/i }).click();
    const portalLink = page.getByRole("link", { name: /open client portal/i });
    await expect(portalLink).toBeVisible();
    const portalHref = await portalLink.getAttribute("href");
    expect(portalHref).toMatch(/^\/p\/[a-z0-9-]+$/);

    // Open /p/[slug] in a fresh, unauthenticated browser context and sign
    const clientContext = await browser.newContext();
    const clientPage = await clientContext.newPage();

    try {
      await clientPage.goto(portalHref!);
      await expect(clientPage.getByRole("button", { name: /approve & lock scope/i })).toBeVisible();

      await clientPage.getByLabel(/your full name \(signature\)/i).fill("Maya Chen");
      await clientPage.getByRole("checkbox").check();
      await clientPage.getByRole("button", { name: /approve & lock scope/i }).click();

      await expect(clientPage.getByText(/scope signed & locked by/i)).toBeVisible();
      await expect(clientPage.getByText(/signature certificate/i)).toBeVisible();

      // Agency side reflects locked status and creates a priced change order
      await page.reload();
      await expect(page.getByText(/signed & locked by/i)).toBeVisible();
      await expect(page.getByText(/activity & audit trail/i)).toBeVisible();

      await page.getByRole("button", { name: /new change order/i }).click();
      await page.getByLabel(/change order title/i).fill("Add multilingual footer");
      await page.getByLabel(/added fee/i).fill("750");
      await page.getByRole("button", { name: /create change order/i }).click();
      await expect(page.getByText("Add multilingual footer")).toBeVisible();

      // Client approves the change order in the portal
      await clientPage.reload();
      await expect(clientPage.getByText("Add multilingual footer")).toBeVisible();
      await clientPage.getByRole("button", { name: /approve \(\+/i }).click();
      await expect(clientPage.getByText(/approved by maya chen/i)).toBeVisible();
    } finally {
      await clientContext.close();
    }
  });
});
