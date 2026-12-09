# ScopeDesk

**ScopeDesk** is a production-ready B2B Micro-SaaS for freelancers and boutique agencies: **Client Proposals, Scope-Creep Shield, Audit-Grade Signatures, Change-Order Billing, and a No-Login Client Approval Portal**.

Send structured proposals with explicit out-of-scope boundaries, lock the signed scope at the database level once the client approves, compute a tamper-evident SHA-256 Signature Certificate, turn extra requests into priced change orders, export clean print/PDF scope records, and monetize workspaces with Free & Pro Stripe subscriptions.

---

## Buyer Quick Start in 5 Minutes

Follow this checklist to go from zip/clone to a live running SaaS locally:

- [ ] **1. Install dependencies**:
  ```bash
  npm install
  ```
- [ ] **2. Create a Supabase project & apply the database schema**:
  - **One-file install (recommended for quick setup)**: Open Supabase **SQL Editor → New Query**, paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
  - **Supabase CLI migrations (optional)**: Use [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) with `supabase db push`, and optionally run [`supabase/seed.sql`](supabase/seed.sql) after signing up a user.
- [ ] **3. Configure Supabase Auth Redirect URLs**:
  - In Supabase **Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` (and `https://yourdomain.com/auth/callback` for production).
- [ ] **4. Create `.env.local`**:
  ```bash
  cp .env.example .env.local
  ```
  Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_APP_URL`.
- [ ] **5. Start & verify**:
  ```bash
  npm run dev
  ```
  Open [http://localhost:3000](http://localhost:3000) and click **Try Demo** (or `/login` → **Enter Demo Workspace**) to launch an isolated, pre-seeded **Northstar Studio** sandbox immediately.

---

## Key Features

- **Proposal Builder & Scope-Creep Shield (`/dashboard/projects/new`, `/dashboard/projects/[id]`)**
  - Dynamic builders for **In-Scope Deliverables**, **Explicit Exclusions (Out-of-Scope Shield)**, and **Payment Milestones** with auto-calculated contract totals.
  - PostgreSQL triggers (`guard_project_integrity`, `guard_locked_scope_items`, `guard_locked_milestones`) enforce scope freeze at the database layer after client sign-off while still allowing deliverable completion and milestone payment status updates.
- **AI Scope Drafter (`/api/ai/draft-scope`)**
  - Paste any messy client email or Slack brief to generate structured deliverables, out-of-scope exclusions, and milestones via **Google Gemini** (`AI_PROVIDER=GEMINI`) or **OpenAI** (`AI_PROVIDER=OPENAI`).
  - Automatically falls back to the deterministic smart template engine (`lib/ai/fallback-drafter.ts`) when `AI_API_KEY` is omitted.
- **Public Client Approval Portal (`/p/[slug]`)**
  - Zero-login, agency-branded portal (`robots: noindex`).
  - One-click **Approve & Lock Scope** electronic signature computing a canonical JSON SHA-256 hash (`signed_document_hash`).
  - **Audit Trail & Printable Signature Certificate**: deduplicated daily `viewed` events, **Activity & Audit Trail** timeline in the dashboard, and a printable **Signature Certificate** block with signer name, UTC timestamp, SHA-256 hash, and audit Event IDs.
  - **Change Order Workflow**: clients approve/decline agency-quoted change orders or submit **Request Additional Work (Change Order)** requests; contract totals update immediately.
- **Transactional Email & Production Hardening**
  - Optional **Resend** email delivery (`RESEND_API_KEY`, `EMAIL_FROM`): emails clients on **Send to client** (with a one-click **Copy link** toast fallback when unconfigured) and notifies agency owners on client signatures and change-order activity.
  - **Upstash Redis** distributed rate limiting (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) with automatic in-memory fallback.
  - Security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`), Zod production env validation, `/api/health`, `sitemap.xml`, `robots.txt`, and generated `opengraph-image`.
- **SaaS Monetization & Billing (`/dashboard/billing`)**
  - **Free tier**: up to 3 active projects (enforced on create, reopen, and duplicate), 1 non-declined change order per project (declined orders don't count and clients can always submit requests; Pro unlocks quoting unlimited), default ScopeDesk Indigo branding.
  - **Pro tier (\$29/mo or \$23/mo billed annually)**: unlimited active projects, unlimited change orders, custom portal branding.
  - Idempotent `/api/stripe/webhook` (`stripe_events`), `past_due` grace-period warning banner, and `current_period_end` display.
- **Isolated One-Click Demo Sandbox (`/login`)**
  - Each visitor gets a fresh private sandbox (`profiles.is_demo = true`), per-IP rate limiting (5/hour), a 200-user cap, **Try the client view** button, **Reset demo data**, and daily cleanup via `/api/cron/cleanup-demo` (`vercel.json`).

---

## Screenshots

Place screenshots in [`docs/screenshots/`](docs/screenshots/README.md) (`1440x900` PNG) to showcase the app in your marketplace listing:

- **Landing Page & Interactive Preview**: `docs/screenshots/01-landing.png` *(placeholder — capture `/`)*
- **Agency Dashboard & Demo Sandbox**: `docs/screenshots/02-dashboard.png` *(placeholder — capture `/dashboard`)*
- **Proposal Builder & AI Scope Drafter**: `docs/screenshots/03-proposal-builder.png` *(placeholder — capture `/dashboard/projects/new`)*
- **Client Approval Portal & Signature Certificate**: `docs/screenshots/04-client-portal.png` *(placeholder — capture `/p/[slug]`)*
- **Billing & Plan Management**: `docs/screenshots/05-billing.png` *(placeholder — capture `/dashboard/billing`)*

---

## Environment Variables

| Variable | Required | Purpose | What breaks if omitted |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | Supabase project URL | Production server fails fast on startup; app cannot reach database or auth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | Supabase public/anon key | Production server fails fast on startup; login, signup, and `/p/[slug]` fail |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** (server) | Privileged key for client signatures, audit log, webhooks, and demo sandboxes | `/api/portal/[slug]/approve`, change-order portal routes, demo login, and Stripe webhook return `503` |
| `NEXT_PUBLIC_APP_URL` | **Yes** (prod) | Canonical base URL for auth redirects, emails, `robots.txt`, and `sitemap.xml` | Defaults to `VERCEL_URL` or `http://localhost:3000`; email links and auth redirects may point to localhost |
| `NEXT_PUBLIC_COMPANY_NAME` | Recommended | Legal operator / company name shown on `/privacy`, `/terms`, `/contact`, footer, and emails | Renders a neutral fallback (`ScopeDesk` / `"the operator of this site"`) — never bracket placeholders |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Recommended | Public support & legal contact address shown on `/privacy`, `/terms`, and `/contact` | Direct email link is omitted and users are directed to the `/contact` form |
| `NEXT_PUBLIC_LEGAL_JURISDICTION` | Recommended | Governing jurisdiction rendered in `/terms` | Renders neutral `"applicable local law"` wording instead of placeholders |
| `AUDIT_SALT` | Recommended | Server salt for SHA-256 hashing client IPs in `audit_events` | Falls back to a slice of `SUPABASE_SERVICE_ROLE_KEY` or dev salt |
| `CRON_SECRET` | Prod Cron | Bearer secret authenticating `/api/cron/cleanup-demo` | Cleanup endpoint returns `503`; expired demo accounts are not purged automatically |
| `ENABLE_DEMO_LOGIN` | Optional | Set `false` to hide the One-Click Demo button | Defaults to `true` (demo enabled) |
| `AI_PROVIDER` | Optional | `OPENAI` or `GEMINI` for `/api/ai/draft-scope` | Defaults to `OPENAI` |
| `AI_API_KEY` | Optional | API key for OpenAI or Gemini | Uses the deterministic smart template drafter (`fallback-drafter.ts`) |
| `RESEND_API_KEY` | Optional | Resend API key for client/owner emails and `/contact` alerts | `sendEmail()` returns `{ sent: false, reason: "not_configured" }`; UI shows **Copy link** toast fallback |
| `EMAIL_FROM` | Optional | Verified sender address (e.g. `ScopeDesk <notifications@yourdomain.com>`) | Email delivery stays disabled (same fallback as above) |
| `CONTACT_EMAIL` | Optional | Support inbox receiving `/contact` form submissions | Falls back to `EMAIL_FROM` when Resend is configured; messages are always stored in `contact_messages` |
| `STRIPE_SECRET_KEY` | Optional | Stripe secret key for Checkout & Billing Portal | Normal workspaces show a neutral "Billing is not enabled on this deployment" notice; `is_demo` sandboxes can use the **Demo only** Pro upgrade simulation |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signing secret (`whsec_...`) | `/api/stripe/webhook` returns `503` until configured |
| `STRIPE_PRO_PRICE_ID` / `STRIPE_PRO_ANNUAL_PRICE_ID` | Optional | Existing Stripe recurring Price IDs | Creates inline `$29/mo` and `$276/yr` subscription line items automatically |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional | Shared distributed rate limiter via Upstash Redis REST | Falls back to per-instance in-memory rate limiting (not shared across serverless instances or cold starts) |

---

## Database Setup Options

1. **Single-file install (`supabase/schema.sql`)**: Copy and run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL Editor. It is idempotent and creates all tables (`profiles`, `projects`, `scope_items`, `milestones`, `change_orders`, `audit_events`, `stripe_events`, `contact_messages`), enums, triggers, RLS policies, and `get_public_project`.
2. **Supabase CLI migrations (`supabase/migrations/0001_init.sql` + `supabase/seed.sql`)**:
   - [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) mirrors `schema.sql` for `supabase db push` / `supabase migration`.
   - [`supabase/seed.sql`](supabase/seed.sql) optionally seeds 2 sample proposals into the first existing `public.profiles` workspace (or safely no-ops if no user exists yet).

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full RLS matrix, scope-lock trigger design, and Mermaid signing flow diagram.

---

## Testing, Quality Checks & CI

```bash
npm run check:schema # Verify supabase/schema.sql matches migrations/0001_init.sql
npm run typecheck    # TypeScript strict check (tsc --noEmit)
npm run lint         # ESLint (eslint-config-next)
npm test             # Vitest unit tests (tests/unit/*.test.ts)
npm run test:e2e     # Playwright E2E suite against `next start`
npm run build        # Production Next.js build
```

- **Vercel Function Region & Database Latency (Important for Production)**: In Vercel **Project Settings → Functions → Function Region**, select the region closest to your Supabase database region (for example, `iad1` for Supabase `us-east-1`, `sin1` for `ap-southeast-1`, or `fra1` for `eu-central-1`). Do **not** hardcode `"regions"` in `vercel.json` so buyers deploying to any region can align functions with their Supabase instance directly in the Vercel dashboard. For example, on our reference deployment (`Vercel Functions: iad1 (US East)` talking to `Supabase: ap-southeast-1 (Singapore)`), each cross-ocean database round trip adds ~220–280ms; switching Vercel Functions to `sin1` to match `ap-southeast-1` drops per-query round-trip latency to ~15–40ms across dashboard loads, demo sign-in, and project duplication.
- **Rate limiting note**: In production with multiple serverless instances, configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Without them, `lib/rate-limit.ts` uses an in-memory map per instance.
- **Playwright E2E note**: Public landing and login specs run against `next start` with zero external dependencies. The full demo -> AI fallback -> client signature -> change order spec automatically skips when live test Supabase credentials are absent.
- **CI**: [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` on every push and pull request.

---

## Troubleshooting

- **Email confirmation link fails or redirects to `localhost`**
  - Verify `NEXT_PUBLIC_APP_URL` matches your running origin (e.g. `http://localhost:3000` or `https://app.yourdomain.com`).
  - Add `<YOUR_APP_URL>/auth/callback` to Supabase **Authentication → URL Configuration → Redirect URLs**.
  - For rapid local testing without checking email, temporarily disable **Confirm email** in Supabase **Authentication → Providers → Email**.
- **RLS or Scope-Lock trigger errors (`insufficient_privilege` / `This proposal is signed and locked`)**
  - Ensure [`supabase/schema.sql`](supabase/schema.sql) was run completely so `handle_new_user`, `owns_project`, `get_public_project`, and column grants exist.
  - Once a proposal is `approved` or `completed`, base deliverables, exclusions, and milestones are intentionally locked by `guard_project_integrity` and `guard_locked_scope`; use **Change Orders** instead of editing base scope.
  - Client portal signing routes require `SUPABASE_SERVICE_ROLE_KEY` on the server (browser JWTs cannot directly set `locked_at`, `approved_at`, or `signed_document_hash`).
- **Testing Stripe webhooks locally with the Stripe CLI**
  1. Set `STRIPE_SECRET_KEY=sk_test_...` in `.env.local`.
  2. Start forwarding webhooks:
     ```bash
     stripe listen --forward-to localhost:3000/api/stripe/webhook
     ```
  3. Copy the `whsec_...` secret printed by the Stripe CLI into `STRIPE_WEBHOOK_SECRET` in `.env.local` and restart `npm run dev`.
  4. Trigger test events (`stripe trigger checkout.session.completed` or `stripe trigger invoice.payment_failed`) and inspect `public.stripe_events` and `public.profiles`.

---

## How to Rebrand and Resell (Under Your Commercial License)

1. **License**: Review [`LICENSE`](LICENSE) and fill in your licensee details. You may rebrand, customize, deploy, and monetize ScopeDesk as your own commercial SaaS product.
2. **Brand Name, Logo & Metadata**:
   - Update [`components/brand/logo.tsx`](components/brand/logo.tsx) with your brand name and mark.
   - Update titles, descriptions, and Open Graph copy in [`app/layout.tsx`](app/layout.tsx), [`app/opengraph-image.tsx`](app/opengraph-image.tsx), and [`app/page.tsx`](app/page.tsx).
3. **Color Palette & Typography**:
   - Edit the CSS custom properties (`--primary`, `--accent`, etc.) in [`app/globals.css`](app/globals.css) and `DEFAULT_BRAND_COLOR` in [`lib/plans.ts`](lib/plans.ts).
4. **Plans & Pricing**:
   - Adjust `FREE_MAX_ACTIVE_PROJECTS`, `FREE_MAX_CHANGE_ORDERS_PER_PROJECT`, `PRO_MONTHLY_PRICE_USD`, and `PRO_ANNUAL_MONTHLY_PRICE_USD` in [`lib/plans.ts`](lib/plans.ts), plus copy in [`components/landing/pricing-section.tsx`](components/landing/pricing-section.tsx) and [`components/billing/billing-panel.tsx`](components/billing/billing-panel.tsx).
5. **Email Sender & Demo Mode**:
   - Configure `RESEND_API_KEY`, `EMAIL_FROM`, and `CONTACT_EMAIL` for your custom domain, and set `ENABLE_DEMO_LOGIN=false` if you want signup-only onboarding in production.
6. **Legal Pages (`/privacy`, `/terms`, `/contact`) — Configure Env Vars & Lawyer Review Required**:
   - The included `/privacy`, `/terms`, and `/contact` pages are plain-language **templates** driven by [`lib/site-config.ts`](lib/site-config.ts) (`NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_JURISDICTION`, and the `LEGAL_LAST_UPDATED` constant). If any variable is unset, the pages render clean neutral fallbacks instead of raw bracket placeholders. Before launching to real customers, **buyers must set these environment variables** (and update `LEGAL_LAST_UPDATED` after edits) and **have a qualified lawyer review the legal text** for your jurisdiction and business model.

---

## Documentation & Policies

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System design, RLS table, scope-lock triggers, and Mermaid signing sequence diagram
- [`CHANGELOG.md`](CHANGELOG.md) — Version history across Phases 1–7
- [`SECURITY.md`](SECURITY.md) — Security architecture and vulnerability disclosure policy
- [`LICENSE`](LICENSE) — Commercial single-buyer license
