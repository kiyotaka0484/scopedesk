# License Note — ScopeDesk

ScopeDesk is distributed under the **ScopeDesk Commercial Single-Buyer License** (full text in [`LICENSE`](LICENSE)). This note summarizes what buyers can and cannot do with the source archive and how to customize it safely. In the event of any discrepancy, the full text of [`LICENSE`](LICENSE) governs.

---

## Included License

- **License type:** Commercial Single-Buyer License (non-exclusive, perpetual, worldwide upon full payment).
- **Licensee details:** Before deploying internally or commercially, fill in your licensee name/company, purchase date, and invoice reference at the top of [`LICENSE`](LICENSE).

## Buyer Rights (Permitted Uses)

- **Commercial SaaS operation:** Build, brand, host, and operate unlimited commercial or internal SaaS deployments owned by you (or the single organization represented by the license), and charge end users for subscriptions or services.
- **Full source modification:** Customize UI components, copy, styling, business rules, plan limits, database schema, email templates, and billing integrations.
- **Private repositories & team access:** Store the modified codebase in private Git repositories accessible to employees and contractors working exclusively on your deployment.
- **Flexible hosting:** Deploy on Vercel, Docker/Docker Compose, a Linux VPS, or any compatible Node.js hosting provider.

## Restrictions

- **No source redistribution or resale:** You may **not** publish the source code publicly, open-source it, sublicense it, or resell ScopeDesk (or a substantially unmodified derivative) as a template, boilerplate, starter kit, or code archive on any marketplace or repository.
- **Single-organization scope:** You may **not** share one license across multiple unrelated companies or buyers. Each independent business entity deploying its own SaaS product requires its own license.

## Third-Party Open-Source Packages

Dependencies installed via `package.json` and `package-lock.json` (including Next.js, React, Tailwind CSS, Base UI, Lucide, Zod, Sonner, Supabase SDKs, Stripe SDK, Vitest, and Playwright) remain subject to their respective open-source licenses.

## Customization & Legal Disclaimer Guidance

1. **Brand identity & legal pages:** Configure `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, and `NEXT_PUBLIC_LEGAL_JURISDICTION` in your deployment environment (documented in `.env.example` and [`HowToSetup.md`](HowToSetup.md)), update `LEGAL_LAST_UPDATED` in `lib/site-config.ts`, and customize the brand mark in `components/brand/logo.tsx`.
2. **Template legal pages (`/privacy`, `/terms`, `/contact`):** The included Privacy Policy and Terms of Service pages are plain-language starting templates only. **ScopeDesk provides no legal advice or legal guarantees.** Have qualified legal counsel review and adapt the legal text for your jurisdiction, business model, and electronic-signature requirements before onboarding paying customers.
3. **Electronic signatures & audit records:** ScopeDesk records typed client approvals with UTC timestamps, salted IP hashes, and canonical SHA-256 document snapshots for auditability and scope locking. Whether electronic records satisfy specific statutory or contractual requirements depends on your jurisdiction and customer agreements.
4. **Warranty disclaimer:** As stated in [`LICENSE`](LICENSE), the software is provided "AS IS" without warranty of any kind.
