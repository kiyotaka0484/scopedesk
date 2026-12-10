# ScopeDesk

**ScopeDesk** (`v1.6.1`) is a commercial-ready B2B Micro-SaaS for freelancers and boutique agencies: **Client Proposals, Scope-Creep Shield, Tamper-Evident Signatures, Paid Change Orders, and a No-Login Client Approval Portal**.

Send structured proposals with explicit out-of-scope exclusions, lock signed terms at the PostgreSQL trigger layer once the client approves, compute a canonical JSON SHA-256 Signature Certificate, convert mid-project extras into priced change orders that atomically update milestones, export clean print/PDF scope records, and monetize workspaces with Free & Pro Stripe subscriptions.

> **Complete deployment guide:** See **[`HowToSetup.md`](HowToSetup.md)** for full step-by-step installation instructions across **VPS (systemd + Nginx)**, **Docker / Docker Compose**, and **Vercel**, plus Supabase setup, security/RLS documentation, and live demo reviewer walkthroughs.

---

## Security Model at a Glance

Every API Route Handler (`app/api/**/route.ts`) and Server Action (`app/dashboard/actions.ts`, `app/(auth)/actions.ts`) begins with an explicit `// AUTH:` guard comment enforced by [`tests/unit/security-auth-guards.test.ts`](tests/unit/security-auth-guards.test.ts) and mirrored in [`SECURITY.md`](SECURITY.md).

| Mutating Endpoint / Action | Who May Call It | Authorization & Integrity Guard | Enforced In |
| --- | --- | --- | --- |
| `createProjectAction` | Signed-in agency user | `supabase.auth.getUser()`, Zod, RLS (`user_id = auth.uid()`), Free/Pro active project limit | `app/dashboard/actions.ts`, `app/dashboard/_actions/projects.ts` |
| `updateProjectAction`, `deleteProjectAction`, `updateProjectStatusAction`, `duplicateProjectAction` | Signed-in project owner | `requireOwnedProject(projectId)` (`getUser()` + `id` & `user_id` ownership query), RLS, DB scope-lock triggers, completion & plan guards | `lib/auth/require-owned-project.ts`, `app/dashboard/_actions/projects.ts` |
| `toggleScopeItemAction`, `updateMilestoneStatusAction` | Signed-in project owner | `requireOwnedProject(projectId)`, RLS, approved/read-only rules, DB lock triggers; service-role audit write runs only after ownership & update succeed | `lib/auth/require-owned-project.ts`, `app/dashboard/_actions/execution.ts` |
| `createChangeOrderAction`, `quoteChangeOrderAction`, `reviseChangeOrderAction`, `deleteChangeOrderAction` | Signed-in project owner | `requireOwnedProject(projectId)`, RLS, `guard_change_order_integrity`, declined revision check, Free/Pro change-order limit | `lib/auth/require-owned-project.ts`, `app/dashboard/_actions/change-orders.ts` |
| `updateProfileSettingsAction`, `changePasswordAction` | Signed-in workspace user | `supabase.auth.getUser()`, RLS + column-level `UPDATE` grant, Pro branding guard; password change verifies current password & blocks `is_demo` | `app/dashboard/_actions/account.ts` |
| `resetDemoWorkspaceAction`, `toggleDemoPlanAction` | Signed-in demo user (`is_demo = true`) | `supabase.auth.getUser()` + `profiles.is_demo === true` (`403` otherwise); `toggleDemoPlanAction` requires Stripe unconfigured & scopes update to `id = user.id AND is_demo = true` | `app/dashboard/_actions/account.ts` |
| `signOutAction`, `leaveDemoToSignupAction` | Signed-in user | Clears caller's own Supabase Auth session cookie via `supabase.auth.signOut()` | `app/dashboard/_actions/account.ts` |
| `signInAction`, `signUpAction`, `forgotPasswordAction`, `resetPasswordAction`, `demoSignInAction` | Public (`resetPasswordAction` requires recovery session) | Zod, Terms consent on signup, rate limits on recovery (`5/15m`) & demo (`5/hr` + `200` live cap), non-enumerating recovery response, recovery `getUser()` | `app/(auth)/actions.ts`, `lib/demo/session.ts` |
| `POST /api/ai/draft-scope` | Signed-in user | `supabase.auth.getUser()` (`401`), per-user+IP rate limit (`20/5m`), Zod validation | `app/api/ai/draft-scope/route.ts` |
| `POST /api/stripe/checkout` | Signed-in user | `supabase.auth.getUser()` (`401`), per-user+IP rate limit (`10/m`), Zod, server-owned Stripe session | `app/api/stripe/checkout/route.ts` |
| `POST /api/stripe/webhook` | Stripe servers | Stripe HMAC signature (`constructEvent`), insert-first `stripe_events` idempotency, scoped profile updates | `app/api/stripe/webhook/route.ts` |
| `GET` / `POST /api/cron/cleanup-demo` | Scheduled cron runner | `Authorization: Bearer <CRON_SECRET>` (`timingSafeEqual`); deletes only `is_demo = true AND created_at < now() - 24h` | `app/api/cron/cleanup-demo/route.ts`, `lib/demo/session.ts` |
| `POST /api/portal/[slug]/approve` | Client holding capability URL *(public by design)* | 128-bit random capability slug, rate limit (`10/m`), Zod consent, `canApproveProposal`, atomic update (`id + public_slug + status='sent' + locked_at IS NULL`), SHA-256 hash + audit event | `app/api/portal/[slug]/approve/route.ts` |
| `POST /api/portal/[slug]/change-orders` | Client holding capability URL *(public by design)* | 128-bit random capability slug, rate limit (`10/m`), Zod, `canRequestChangeOrder` (`approved` only), audit event | `app/api/portal/[slug]/change-orders/route.ts` |
| `POST /api/portal/[slug]/change-orders/[orderId]/decision` | Client holding capability URL *(public by design)* | 128-bit random capability slug, explicit `order.project_id === project.id` verification, rate limit (`15/m`), Zod, `canDecideChangeOrder`, `decide_change_order_atomic` RPC, audit event | `app/api/portal/[slug]/change-orders/[orderId]/decision/route.ts` |
| `POST /api/contact` | Public visitor *(public by design)* | Per-IP rate limit (`5/10m`), Zod, salted IP hash, write-only insert into `contact_messages` | `app/api/contact/route.ts` |

**Why public portal endpoints require no login:** Clients reviewing proposals have no ScopeDesk accounts so sign-off stays frictionless. Access is guarded by a **128-bit cryptographically random capability URL** (16 CSPRNG bytes encoded bijectively to 25 base36 chars, zero modulo bias; drafts are never exposed), zero direct `anon` table grants (`get_public_project` RPC only), per-IP+slug rate limiting, strict Zod validation, server-side state machines with `order.project_id === project.id` checks, atomic PostgreSQL locks, and append-only SHA-256 audit events.

---

## Screenshots

### Landing Page & Interactive Preview (`/`)
![ScopeDesk Landing Page and Interactive Preview](docs/screenshots/01-landing.png)

### Agency Dashboard & Isolated Demo Sandbox (`/dashboard`)
![ScopeDesk Agency Dashboard](docs/screenshots/02-dashboard.png)

### Proposal Builder, Starter Templates & AI Scope Drafter (`/dashboard/projects/new`)
![ScopeDesk Proposal Builder](docs/screenshots/03-proposal-builder.png)

### No-Login Client Approval Portal (`/p/[slug]`)
![ScopeDesk Client Approval Portal](docs/screenshots/04-client-portal.png)

### Billing, Plan Limits & Subscription Management (`/dashboard/billing`)
![ScopeDesk Billing and Subscription Management](docs/screenshots/05-billing.png)

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js `16.5.1` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`, `proxy.ts`) |
| **UI & Styling** | React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, Base UI (`@base-ui/react`), shadcn primitives, `lucide-react`, `sonner`, `geist` |
| **Database & Auth** | Supabase PostgreSQL + Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) with Row Level Security & PL/pgSQL scope-lock triggers |
| **Validation & Security** | Zod `4.6.7`, runtime CSP (`proxy.ts` + `lib/security/csp.ts`), static security headers (`next.config.ts`), SHA-256 canonical document hashing |
| **Billing (Optional)** | Stripe `23.3.0` (Checkout, Customer Portal, idempotent webhook sync via `stripe_events`, `past_due` grace handling) |
| **AI Drafting (Optional)** | OpenAI (`gpt-4o-mini`) or Google Gemini (`gemini-2.5-flash`) with deterministic fallback drafter (`lib/ai/fallback-drafter.ts`) |
| **Email & Rate Limiting (Optional)** | Resend transactional emails (`lib/email/`), Upstash Redis REST distributed rate limiter (`lib/rate-limit.ts`) with in-memory fallback |
| **Testing & Containers** | Vitest `5.1.2`, Playwright `1.65.2`, ESLint `10` (`eslint-config-next`), GitHub Actions CI, multi-stage `Dockerfile` & `docker-compose.yml` |

---

## Implemented Features

- **Proposal Builder & Scope-Creep Shield (`/dashboard/projects/new`, `/dashboard/projects/[id]`)**
  - Dynamic builders for **In-Scope Deliverables**, **Explicit Exclusions (Out-of-Scope Shield)**, and **Payment Milestones**, plus 3 built-in starter templates (**Website**, **Branding**, **App MVP**).
  - Non-destructive reconciliation on edit (`lib/proposal-reconcile.ts`) preserves completed deliverables and paid milestones while blocking accidental removal of paid milestones.
  - Confirmation guards for sending proposals, saving/sending `$0` proposals, and completing projects with incomplete deliverables or unpaid balances; unsaved-changes protection on proposal and settings forms.
  - Database-layer scope freeze (`guard_project_integrity`, `guard_locked_scope_items`, `guard_locked_milestones`) locks base scope and pricing once signed while still allowing deliverable check-offs and milestone payment tracking. Completed projects are enforced read-only (with controlled reopening).
- **AI Scope Drafter (`/api/ai/draft-scope`)**
  - Paste a client brief or email to generate structured deliverables, out-of-scope items, and balanced milestones using **OpenAI** (`AI_PROVIDER=OPENAI`) or **Google Gemini** (`AI_PROVIDER=GEMINI`).
  - Automatically falls back to the deterministic keyword/intent/budget/page-count template engine (`lib/ai/fallback-drafter.ts`) when `AI_API_KEY` is omitted.
- **No-Login Client Approval Portal (`/p/[slug]`)**
  - Agency-branded, `robots: noindex` portal served through a read-only `SECURITY DEFINER` RPC (`get_public_project`) with zero direct `anon` table grants.
  - Explicit e-signature consent (unchecked checkbox + empty signer name input by default) computes a canonical JSON SHA-256 hash stored in `projects.signed_document_hash` and `audit_events`.
  - Clean Print/PDF view including a **Signature Certificate** block (signer name, UTC timestamp, SHA-256 document hash, and audit Event IDs).
- **Paid Change Orders & Decline Revision Flow**
  - Agencies can quote new change orders or price incoming client requests submitted from the portal.
  - Approving a change order executes `decide_change_order_atomic` (PostgreSQL transaction with `FOR UPDATE` row locking) to approve the order and create a matching `"Change order: <title>"` pending milestone atomically.
  - Declined change orders stay in history and support **Revise and re-send** (`supersedes_id`) to issue an updated quote without losing the prior record.
- **Audit Trail & Responsive Dashboard UX**
  - Immutable server-written `audit_events` covering 11 event types (`sent`, `viewed`, `approved`, `completed`, `project_reopened`, `milestone_paid`, `milestone_status_changed`, `change_requested`, `change_quoted`, `change_approved`, `change_rejected`) with salted IP hashes (`AUDIT_SALT`) and a human-readable **Activity & Audit Trail** timeline.
  - Lightweight 15-second / window-focus / visibility refresh on dashboard routes so client signatures appear without manual reload, single-source optimistic state updates, and route-level loading skeletons (`/dashboard`, `/dashboard/projects/[id]`, `/dashboard/billing`, `/p/[slug]`).
- **SaaS Monetization & Plan Gating (`/dashboard/billing`)**
  - **Free tier**: up to 3 active projects (enforced server-side on create, reopen, and duplicate), 1 non-declined change order per project (declined orders do not consume the slot, and clients can always submit requests; Pro unlocks quoting unlimited), default ScopeDesk Indigo branding.
  - **Pro tier ($29/mo or $23/mo billed annually)**: unlimited active projects, unlimited priced change orders and quotes, and custom portal brand color.
  - Idempotent `/api/stripe/webhook` (`stripe_events`), `past_due` grace-period billing warning banner, `current_period_end` display, and a neutral disabled notice when Stripe is unconfigured.
- **Isolated One-Click Demo Sandbox (`/login`)**
  - Creates a dedicated temporary workspace (`profiles.is_demo = true`) seeded with 3 realistic projects, canonical SHA-256 hashes, and audit timelines so concurrent reviewers never interfere with each other.
  - Protected by per-IP rate limiting (5/hour), a 200-user active sandbox cap, **Try the client view**, **Reset demo data**, demo-only Pro plan simulation, and scheduled 24-hour cleanup (`/api/cron/cleanup-demo`).
- **Account Recovery, Legal Templates & Production Hardening**
  - Email/password authentication with signup Terms/Privacy consent, `/forgot-password` and `/reset-password` recovery flow, and Settings password update.
  - Env-driven `/privacy`, `/terms`, and `/contact` templates (`lib/site-config.ts`, storing inquiries in `contact_messages` with optional Resend alert), plus `/sitemap`, `sitemap.xml`, `robots.txt`, and generated Open Graph image.
  - Startup production env validation (`instrumentation.ts`), `/api/health` readiness endpoint, optional Resend email delivery, and optional Upstash Redis distributed rate limiting.

---

## Quick Installation

Full production instructions for **VPS**, **Docker**, and **Vercel** live in **[`HowToSetup.md`](HowToSetup.md)**.

### 1. Local Development (5 Minutes)

Prerequisites: **Node.js 22 LTS** (`>= 20.9`), **npm 10+**, and a **Supabase** project.

```bash
# 1. Install dependencies
npm ci

# 2. Configure environment variables
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, and NEXT_PUBLIC_APP_URL

# 3. Apply database/schema.sql (or supabase/schema.sql) in the Supabase SQL Editor
#    and add http://localhost:3000/auth/callback to Supabase Auth Redirect URLs

# 4. Run locally
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Try One-Click Demo** (or `/login` → **Enter Demo Workspace**) to explore a private pre-seeded **Northstar Studio** workspace immediately.

### 2. Docker & Docker Compose

ScopeDesk ships with a multi-stage `Dockerfile` (Node.js 22 Alpine, `tini`, non-root `nextjs` user, `/api/health` healthcheck) and `docker-compose.yml` (external `.env.local` configuration + persistent `scopedesk_next_cache` volume):

```bash
cp .env.example .env.local
# Fill in your Supabase and app URL variables in .env.local

docker compose --env-file .env.local up -d --build
curl -s http://localhost:3000/api/health   # {"ok":true,"db":true}
```

### 3. VPS (Ubuntu/Debian + `systemd` + Nginx) & Vercel

- **VPS:** Build with `npm ci && npm run build`, run `npm run start -- -H 127.0.0.1 -p 3000` under `systemd`, proxy with Nginx + Certbot TLS, and schedule `/api/cron/cleanup-demo` via cron. See [`HowToSetup.md` §5](HowToSetup.md#5-target-1--vps-deployment-ubuntu--debian-linux).
- **Vercel:** Import the repository, add your Production environment variables, align **Function Region** with your Supabase region (e.g., `sin1` for `ap-southeast-1`, `iad1` for `us-east-1`, `fra1` for `eu-central-1`), and add `https://<your-domain>/auth/callback` to Supabase Auth Redirect URLs. `vercel.json` automatically configures daily `/api/cron/cleanup-demo` cleanup when `CRON_SECRET` is set. See [`HowToSetup.md` §7](HowToSetup.md#7-target-3--vercel-deployment).

---

## Database Setup Options

All schema files (`database/schema.sql`, `supabase/schema.sql`, and `supabase/migrations/0001_init.sql`) are **byte-for-byte identical**, enforced automatically by `npm run check:schema`:

1. **Single-file install:** Paste [`database/schema.sql`](database/schema.sql) (identical to [`supabase/schema.sql`](supabase/schema.sql)) into the Supabase SQL Editor and run once. It is idempotent and creates all 8 tables (`profiles`, `projects`, `scope_items`, `milestones`, `change_orders`, `audit_events`, `stripe_events`, `contact_messages`), enums, indexes, RLS policies, column-level grants, triggers, and RPCs.
2. **Supabase CLI migrations:** Use [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) with `supabase db push`.
3. **Optional sample seed:** Run [`database/seed.sql`](database/seed.sql) (identical to [`supabase/seed.sql`](supabase/seed.sql)) after creating your first account if you want sample proposals inside a non-demo workspace.

See [`docs/DATABASE.md`](docs/DATABASE.md) for the complete table, RLS, grant, RPC, trigger, and foreign-key index reference, and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the system design and Mermaid signing sequence diagram.

---

## Environment Variables

All 19 variables are documented in [`.env.example`](.env.example) and [`HowToSetup.md` §3](HowToSetup.md#3-environment-variables-reference):

| Variable | Required | Purpose | Fallback / Impact if Omitted |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | Supabase project URL | Production server fails fast on startup |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | Supabase public/anon key | Production server fails fast on startup |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** (server) | Privileged server key for client signatures, audit trail, webhooks, demo sandboxes | Portal writes, demo login, `/contact`, and Stripe webhook return `503` |
| `NEXT_PUBLIC_APP_URL` | **Yes** (prod) | Canonical origin for auth redirects, emails, `robots.txt`, `sitemap.xml` | Defaults to `VERCEL_URL` or `http://localhost:3000` |
| `NEXT_PUBLIC_COMPANY_NAME` | Recommended | Operator/company name rendered on `/privacy`, `/terms`, `/contact`, footer, and emails | Neutral fallback (`ScopeDesk` / `"the operator of this site"`) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Recommended | Support & legal contact address shown on legal/contact pages | Direct email link omitted; visitors directed to `/contact` form |
| `NEXT_PUBLIC_LEGAL_JURISDICTION` | Recommended | Governing jurisdiction rendered in `/terms` | Neutral `"applicable local law"` fallback |
| `AUDIT_SALT` | Recommended | Server salt for SHA-256 IP hashing in `audit_events` | Derives fallback from `SUPABASE_SERVICE_ROLE_KEY` / dev salt |
| `CRON_SECRET` | Prod Cron | Bearer token authenticating `/api/cron/cleanup-demo` | Cleanup endpoint returns `503` |
| `ENABLE_DEMO_LOGIN` | Optional | Toggle One-Click Demo Sandbox (`true` / `false`) | Defaults to `true` |
| `AI_PROVIDER` | Optional | `OPENAI` or `GEMINI` for `/api/ai/draft-scope` | Defaults to `OPENAI` |
| `AI_API_KEY` | Optional | OpenAI or Gemini API key | Uses deterministic smart template drafter (`fallback-drafter.ts`) |
| `RESEND_API_KEY` | Optional | Resend API key for client/owner emails and `/contact` alerts | Returns `{ sent: false, reason: "not_configured" }`; UI offers **Copy link** fallback |
| `EMAIL_FROM` | Optional | Verified sender address (`ScopeDesk <notifications@yourdomain.com>`) | Email delivery stays disabled (graceful fallback) |
| `CONTACT_EMAIL` | Optional | Inbox receiving `/contact` notifications | Falls back to `EMAIL_FROM`; messages always save in `contact_messages` |
| `STRIPE_SECRET_KEY` | Optional | Stripe secret key for Checkout & Billing Portal | Normal users see neutral disabled notice; `is_demo` sandboxes can simulate Pro |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signing secret (`whsec_...`) | `/api/stripe/webhook` returns `503` |
| `STRIPE_PRO_PRICE_ID` / `STRIPE_PRO_ANNUAL_PRICE_ID` | Optional | Pre-created Stripe recurring Price IDs | Generates inline `$29/mo` and `$276/yr` subscription line items |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional | Distributed Upstash Redis rate limiting across instances | Falls back to per-instance in-memory rate limiter |

---

## Testing, Quality Checks & Packaging

```bash
npm run check:schema   # Verify byte-for-byte parity of supabase/ and database/ SQL files
npm run check:hygiene  # Verify zero forbidden artifacts or credentials in tracked files
npm run typecheck      # Next.js typegen + TypeScript strict check (tsc --noEmit)
npm run lint           # ESLint (eslint-config-next)
npm test               # Vitest unit & mocked integration suite (19 files, 97 tests)
npm run test:e2e       # Playwright Chromium E2E & zero-CSP-violation suite against `next start`
npm run build          # Production Next.js 16 build
npm run package:zip    # Build & verify reproducible ScopeDesk-v<version>.zip + SHA-256 checksum
```

- **Region alignment note:** Align your deployment region (Vercel Function Region or VPS/Docker host) with your Supabase database region to keep round-trip query latency around ~15–40ms instead of ~220–280ms across oceans. `vercel.json` intentionally avoids hardcoding `"regions"`.
- **Rate limiting note:** In multi-instance production deployments, set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so limits are shared across serverless instances and cold starts.
- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs `npm ci`, `check:schema`, `check:hygiene`, `typecheck`, `lint`, `test`, and `build` on every push and pull request.

---

## Troubleshooting

- **Email confirmation link redirects to `localhost`:** Verify `NEXT_PUBLIC_APP_URL` matches your deployed origin and add `<YOUR_APP_URL>/auth/callback` to Supabase **Authentication → URL Configuration → Redirect URLs**.
- **Scope-lock or RLS errors (`insufficient_privilege` / `This proposal is signed and locked`):** Ensure `database/schema.sql` (or `supabase/schema.sql`) was executed completely. Signed proposals freeze base deliverables, exclusions, and pricing by design — use **Change Orders** for additions. Portal signing routes require `SUPABASE_SERVICE_ROLE_KEY` on the server.
- **Testing Stripe webhooks locally:** Run `stripe listen --forward-to localhost:3000/api/stripe/webhook`, set the printed `whsec_...` secret as `STRIPE_WEBHOOK_SECRET`, restart `npm run dev`, and trigger `checkout.session.completed` or `invoice.payment_failed`.

---

## Rebranding & Legal Template Notice

1. **Brand & Visuals:** Update [`components/brand/logo.tsx`](components/brand/logo.tsx), metadata in [`app/layout.tsx`](app/layout.tsx) / [`app/opengraph-image.tsx`](app/opengraph-image.tsx) / [`app/page.tsx`](app/page.tsx), and theme variables in [`app/globals.css`](app/globals.css) + `DEFAULT_BRAND_COLOR` in [`lib/plans.ts`](lib/plans.ts).
2. **Plans & Limits:** Edit `FREE_MAX_ACTIVE_PROJECTS`, `FREE_MAX_CHANGE_ORDERS_PER_PROJECT`, and pricing constants in [`lib/plans.ts`](lib/plans.ts).
3. **Legal Pages (`/privacy`, `/terms`, `/contact`):** Driven by [`lib/site-config.ts`](lib/site-config.ts) (`NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_JURISDICTION`, `LEGAL_LAST_UPDATED`). These pages are plain-language **templates** — set your environment variables and **have qualified legal counsel review them** before serving real customers.

---

## Licensing

ScopeDesk is distributed under a **Commercial Single-Buyer License**:

- **[`LICENSE`](LICENSE)** — Complete commercial single-buyer license text (rights to rebrand, modify, deploy, and monetize as a hosted SaaS; prohibition on redistributing or reselling the raw source code or template).
- **[`LICENSE-NOTE.md`](LICENSE-NOTE.md)** — Plain-language buyer guide covering included rights, restrictions, third-party open-source dependencies, legal-template disclaimers, and customization notes.

---

## Additional Documentation

- [`HowToSetup.md`](HowToSetup.md) — Complete installation guide for VPS, Docker, and Vercel, env reference, security model, and reviewer demo walkthrough
- [`AGENTS.md`](AGENTS.md) — Architecture, folder layout, database design, auth/authorization rules, coding conventions, and workflow reference for developers and AI agents
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System design, RLS matrix, scope-lock triggers, and Mermaid signing sequence diagram
- [`docs/DATABASE.md`](docs/DATABASE.md) — Full table reference, RLS policies, column grants, `SECURITY DEFINER` RPCs, triggers, and foreign-key index coverage
- [`CHANGELOG.md`](CHANGELOG.md) — Release history from `v1.0.0` through `v1.6.1`
- [`SECURITY.md`](SECURITY.md) — Security model at a glance, built-in controls, dependency audit log, and vulnerability reporting policy
