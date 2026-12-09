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
    test.setTimeout(60_000);
    const origin = baseURL ?? "http://127.0.0.1:3005";
    const collectors = await attachIssueCollectors(page, origin);

    const publicRoutes = [
      "/login",
      "/signup",
      "/forgot-password",
      "/privacy",
      "/terms",
      "/contact",
      "/sitemap",
      "/",
    ];
    for (const route of publicRoutes) {
      const response = await page.goto(route, { waitUntil: "load" });
      expect(response?.status(), `${route} status`).toBe(200);

      const csp = response?.headers()["content-security-policy"] ?? "";
      expect(csp, `${route} must return Content-Security-Policy`).toContain("default-src 'self'");
      expect(csp, `${route} CSP must not include 'unsafe-eval'`).not.toContain("'unsafe-eval'");
    }

    // Verify Next.js hydration works on interactive landing preview tabs under the CSP
    await page.getByRole("tab", { name: /2\. client approval/i }).click();
    await expect(page.getByText(/electronic scope sign-off/i)).toBeVisible();
    await expect(
      page.getByText(/by typing your name you agree this is your electronic signature/i),
    ).toBeVisible();
    await expect(page.getByLabel(/client full name/i)).toHaveValue("");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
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
    await expect(page.getByRole("link", { name: /forgot password\?/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /enter demo workspace/i })).toBeVisible();
  });

  test("public legal, contact, sitemap, forgot-password, and signup?plan=pro flows render consistently", async ({
    page,
  }) => {
    // Footer links & Pro pricing link on landing page
    await page.goto("/");
    const footer = page.locator("footer");
    await expect(footer.getByRole("link", { name: /^privacy$/i })).toHaveAttribute("href", "/privacy");
    await expect(footer.getByRole("link", { name: /^terms$/i })).toHaveAttribute("href", "/terms");
    await expect(footer.getByRole("link", { name: /^contact$/i })).toHaveAttribute("href", "/contact");
    await expect(footer.getByRole("link", { name: /^sitemap$/i })).toHaveAttribute("href", "/sitemap");
    await expect(footer).toContainText(String(new Date().getFullYear()));

    const proLink = page.getByRole("link", { name: /get started with pro/i });
    await expect(proLink).toHaveAttribute("href", /^\/signup\?plan=pro/);
    await proLink.click();
    await page.waitForURL("**/signup?plan=pro*");
    await expect(page.getByText(/scopedesk pro selected/i)).toBeVisible();
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await expect(page.getByRole("button", { name: /create account & continue to pro/i })).toBeDisabled();

    // Forgot password & reset password pages
    await page.goto("/forgot-password");
    await expect(page.getByRole("button", { name: /send password reset link/i })).toBeVisible();
    await page.goto("/reset-password");
    await expect(page.getByText(/reset link expired or missing/i)).toBeVisible();

    // Legal & contact pages render configured or neutral copy — never raw bracket placeholders
    const bracketPlaceholders = /\[COMPANY NAME\]|\[SUPPORT EMAIL\]|\[JURISDICTION\]|\[DATE\]/;

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /^privacy policy$/i })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(bracketPlaceholders);

    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /^terms of service$/i })).toBeVisible();
    await expect(page.getByText(/electronic-signature & scope-lock disclaimer/i)).toBeVisible();
    await expect(page.locator("main")).not.toContainText(bracketPlaceholders);

    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: /^contact us$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /send message/i })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(bracketPlaceholders);

    await page.goto("/sitemap");
    await expect(page.getByRole("heading", { name: /^sitemap$/i })).toBeVisible();
  });

  test("demo sandbox -> AI fallback draft -> send -> client sign -> locked -> mark milestone paid -> change order approve", async ({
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

    // Verify seeded signed project has real canonical SHA-256 certificate & audit timeline
    await page.getByRole("link", { name: /brand identity refresh/i }).first().click();
    await page.waitForURL("**/dashboard/projects/*");
    await expect(page.getByText(/activity & audit trail/i)).toBeVisible();
    await expect(page.getByText(/scope signed & locked/i)).toBeVisible();
    const seededPortalHref = await page
      .getByRole("link", { name: /open client portal/i })
      .getAttribute("href");
    expect(seededPortalHref).toMatch(/^\/p\/[a-z0-9-]+$/);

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

    await page.getByRole("button", { name: /^save$/i }).click();
    await page.waitForURL("**/dashboard/projects/*");

    // Send to client (draft -> sent) with confirmation dialog (verify proper spacing: "3 milestones")
    await page.getByRole("button", { name: /send to client/i }).click();
    await expect(page.getByText(/milestone sum \(3 milestones\)/i)).toBeVisible();
    await page.getByRole("button", { name: /confirm & send/i }).click();
    const portalLink = page.getByRole("link", { name: /open client portal/i });
    await expect(portalLink).toBeVisible();
    const portalHref = await portalLink.getAttribute("href");
    expect(portalHref).toMatch(/^\/p\/[a-z0-9-]+$/);

    // Open /p/[slug] in a fresh, unauthenticated browser context and sign
    const clientContext = await browser.newContext();
    const clientPage = await clientContext.newPage();

    try {
      // Confirm seeded signed project's Signature Certificate has a real SHA-256 hash
      await clientPage.goto(seededPortalHref!);
      await expect(clientPage.getByText(/signature certificate/i)).toBeVisible();
      await expect(clientPage.getByText(/recorded prior to hash indexing/i)).toHaveCount(0);
      await expect(clientPage.locator("main")).toContainText(/[a-f0-9]{64}/);

      // Sign the newly created proposal
      await clientPage.goto(portalHref!);
      await expect(clientPage.getByRole("button", { name: /approve & lock scope/i })).toBeVisible();

      await clientPage.getByLabel(/your full name \(signature\)/i).fill("Maya Chen");
      await clientPage.getByRole("checkbox").check();
      await clientPage.getByRole("button", { name: /approve & lock scope/i }).click();

      await expect(clientPage.getByText(/scope signed & locked by/i)).toBeVisible();
      await expect(clientPage.getByText(/signature certificate/i)).toBeVisible();

      // Agency side reflects locked status and allows marking a milestone Paid (regression check)
      await page.reload();
      await expect(page.getByText(/signed & locked by/i)).toBeVisible();
      await expect(page.getByText(/activity & audit trail/i)).toBeVisible();

      const markPaidBtn = page.getByRole("button", { name: /^mark paid$/i }).first();
      await expect(markPaidBtn).toBeEnabled();
      await markPaidBtn.click();
      await expect(page.getByText(/milestone marked as paid/i)).toBeVisible();
      await expect(page.getByText("$4,000.00")).toBeVisible();

      // Persist across a hard reload
      await page.reload();
      await expect(page.getByText("$4,000.00")).toBeVisible();
      await expect(page.getByLabel("Milestone status").first()).toHaveValue("paid");

      // Create a priced change order
      await page.getByRole("button", { name: /new change order/i }).click();
      await page.getByLabel(/change order title/i).fill("Add multilingual footer");
      await page.getByLabel(/added fee/i).fill("750");
      await page.getByLabel(/timeline impact/i).fill("2");
      await page.getByRole("button", { name: /review & publish quote/i }).click();
      await page.getByRole("button", { name: /confirm & publish quote/i }).click();
      await expect(page.getByText("Add multilingual footer")).toBeVisible();

      // Client must type their name (not prefilled) before approving the change order in the portal
      await clientPage.reload();
      await expect(clientPage.getByText("Add multilingual footer")).toBeVisible();
      const coNameInput = clientPage.getByLabel(/full name to approve or decline change order/i);
      await expect(coNameInput).toHaveValue("");
      await expect(clientPage.getByRole("button", { name: /approve \(\+/i })).toBeDisabled();
      await coNameInput.fill("Maya Chen");
      await clientPage.getByRole("button", { name: /approve \(\+/i }).click();
      await expect(clientPage.getByText(/approved by maya chen/i)).toBeVisible();

      // Auto-created change-order milestone can also be marked Paid on the locked project
      await page.reload();
      await expect(page.getByText("Change order: Add multilingual footer")).toBeVisible();
      await page.getByRole("button", { name: /^mark paid$/i }).last().click();
      await expect(page.getByText(/milestone marked as paid/i)).toBeVisible();
      await page.reload();
      await expect(page.getByText("$4,750.00")).toBeVisible();
    } finally {
      await clientContext.close();
    }
  });
});
