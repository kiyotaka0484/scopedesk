<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# ScopeDesk — Developer & AI Agent Guide

This guide documents ScopeDesk's actual architecture, folder layout, database design, security boundaries, coding conventions, test commands, and deployment workflow so developers and AI coding tools can navigate and extend the codebase safely.

---

## 1. Architecture Overview

- **Framework:** Next.js `16.5.1` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`) on React `19.3.1` and TypeScript `5`.
- **Styling & UI:** Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), Base UI (`@base-ui/react`) via shadcn primitives (`components/ui/`), `lucide-react`, `sonner` toasts, and `geist` typography.
- **Backend & Persistence:** Supabase PostgreSQL + Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`). Agency reads/writes execute with the caller's JWT (enforced by RLS); privileged server operations (client portal signatures, immutable audit logging, Stripe webhook updates, contact storage, demo sandbox provisioning) use `lib/supabase/admin.ts` (`server-only` + `SUPABASE_SERVICE_ROLE_KEY`).
- **Next.js 16 Proxy (`proxy.ts`):** Replaces legacy `middleware.ts`. Refreshes Supabase cookies, protects `/dashboard/**` routes, and injects the runtime `Content-Security-Policy` header built by `lib/security/csp.ts`. Static security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) are set in `next.config.ts`.
- **Optional Integrations (Graceful Degradation):**
  - **Billing:** Stripe Checkout, Customer Portal, and idempotent webhook sync (`app/api/stripe/**`, `lib/stripe/server.ts`).
  - **AI Drafting:** OpenAI (`gpt-4o-mini`) or Google Gemini (`gemini-2.5-flash`) in `app/api/ai/draft-scope/route.ts`, falling back to the deterministic keyword/intent engine in `lib/ai/fallback-drafter.ts`.
  - **Email:** Resend (`lib/email/send.ts`, `lib/email/template.ts`, `lib/email/notifications.ts`); returns `{ sent: false, reason: "not_configured" }` and never throws when unconfigured.
  - **Rate Limiting:** Upstash Redis REST in `lib/rate-limit.ts` with automatic in-memory fallback.

---

## 2. Folder Structure

```text
.
├── app/
│   ├── (auth)/                   # /login, /signup, /forgot-password, /reset-password + auth Server Actions
│   ├── api/
│   │   ├── ai/draft-scope/       # Authenticated AI scope drafting endpoint
│   │   ├── contact/              # Public /contact submission handler (rate-limited, service-role insert)
│   │   ├── cron/cleanup-demo/    # CRON_SECRET-protected 24h demo sandbox cleanup
│   │   ├── health/               # GET /api/health -> { ok: true, db: boolean }
│   │   ├── portal/[slug]/        # Public client portal read, approve, change-order request & decision routes
│   │   └── stripe/               # Authenticated checkout + signature-verified webhook
│   ├── auth/callback/            # Supabase OAuth / email confirmation / password recovery exchange
│   ├── dashboard/                # Protected agency workspace: overview, billing, settings, projects/new, projects/[id]
│   │   ├── actions.ts            # Thin "use server" facade delegating to _actions/{account,change-orders,execution,projects,shared}
│   │   └── loading.tsx           # Route-level skeleton (plus billing/loading.tsx & projects/[id]/loading.tsx)
│   ├── p/[slug]/                 # No-login Client Approval Portal (robots: noindex) + loading.tsx
│   ├── privacy/, terms/, contact/, sitemap/  # Public legal, support, and navigation pages
│   ├── opengraph-image.tsx       # Generated Open Graph social card
│   ├── robots.ts, sitemap.ts     # Search engine directives (disallows /dashboard, /api, /p/)
│   └── page.tsx                  # Marketing landing page with interactive preview
├── components/
│   ├── auth/                     # Auth forms (login, signup, forgot/reset password)
│   ├── billing/                  # BillingPanel, UpgradePlanModal
│   ├── brand/                    # ScopeDesk Logo mark
│   ├── contact/                  # ContactForm
│   ├── dashboard/                # DashboardWorkspace, ProjectDetailWorkspace, ProjectsList, ActivityTimeline,
│   │                             # ChangeOrderControls, MilestoneStatusControl, DeliverableToggle, FocusRefresher,
│   │                             # DeleteProjectDialog, SettingsForm, DemoSandboxBanner, nav components
│   ├── landing/                  # InteractiveHeroPreview, PricingSection
│   ├── layout/                   # SiteFooter
│   ├── portal/                   # ClientPortal (signature form, change-order workflow, printable Signature Certificate)
│   ├── project/                  # ProjectStatusBadge, MilestoneStatusBadge, ChangeOrderStatusBadge
│   ├── projects/                 # ProposalForm, UnlockedProjectTabs, AiScopeDrafterModal
│   └── ui/                       # Base UI / shadcn primitives
├── database/
│   ├── schema.sql                # Byte-for-byte compatibility copy of supabase/schema.sql
│   └── seed.sql                  # Byte-for-byte compatibility copy of supabase/seed.sql
├── supabase/
│   ├── schema.sql                # Canonical single-file idempotent schema
│   ├── migrations/0001_init.sql  # Byte-for-byte mirror for Supabase CLI
│   └── seed.sql                  # Optional sample seed script
├── lib/
│   ├── ai/                       # brief-parser.ts, templates/{digital,creative}-templates.ts, fallback-drafter.ts
│   ├── auth/require-owned-project.ts # Shared (a) getUser -> (b) owner check -> (c) mutate/audit guard
│   ├── demo/                     # seed-data.ts (pure + assertValidSeedWorkspace), seed.ts, session.ts
│   ├── email/                    # send.ts, template.ts, notifications.ts
│   ├── security/csp.ts           # Runtime Content-Security-Policy builder
│   ├── stripe/server.ts          # Lazy Stripe SDK factory
│   ├── supabase/                 # client.ts, server.ts (uses next/cache io()), admin.ts (server-only), proxy.ts
│   ├── audit.ts, audit-helpers.ts # Canonical JSON SHA-256 hashing, IP hashing, state guards, audit writer
│   ├── env.ts                    # Typed env helpers + production fail-fast Zod validation
│   ├── form-data.ts              # Safe FormData string extraction helper
│   ├── format.ts                 # formatCurrency, formatDate, formatDateTime (UTC), formatUtcTimestamp, pluralize
│   ├── optimistic-deletes.ts     # Shared useSyncExternalStore client store for instant delete UX
│   ├── plans.ts                  # Single source of truth for Free/Pro limits, features & change-order counting
│   ├── project-rules.ts          # Pure deliverable/milestone/completion/change-order rules & audit timeline labels
│   ├── projects.ts               # contractTotal, paidAmount, deliverableProgress, isMoneyPlanBalanced
│   ├── proposal-reconcile.ts     # Non-destructive upsert/delete reconciliation preserving paid milestones
│   ├── rate-limit.ts             # Upstash Redis REST + in-memory fallback limiter
│   ├── site-config.ts            # Env-driven legal/company config with neutral fallbacks (zero bracket placeholders)
│   ├── starter-templates.ts      # 3 starter proposal templates (Website, Branding, App MVP)
│   ├── utils.ts                  # cn() helper (clsx + tailwind-merge)
│   └── validations.ts            # All Zod schemas & field error helpers
├── scripts/
│   ├── lib/                      # archive-rules.mjs (forbidden paths & secret scanner), zip-io.mjs (reproducible ZIP I/O)
│   ├── check-schema.mjs          # Enforces byte-for-byte parity across supabase/ and database/ SQL files
│   ├── check-archive-hygiene.mjs # Blocks forbidden artifacts and real credentials
│   └── package-zip.mjs           # Builds & verifies reproducible ScopeDesk/ submission ZIP + SHA-256 checksum
├── tests/
│   ├── unit/                     # Vitest unit & mocked-Supabase integration tests (19 files, 97 tests)
│   └── e2e/scopedesk.spec.ts     # Playwright Chromium E2E & zero-CSP-violation suite
├── types/                        # database.ts (Supabase table/RPC types), portal.ts (PublicProject & ApiResult)
├── proxy.ts                      # Next.js 16 request proxy (session refresh + CSP)
├── instrumentation.ts            # Startup hook calling validateProductionEnv()
├── .nvmrc                        # Pinned Node.js major version (22)
├── Dockerfile, docker-compose.yml, .dockerignore
├── HowToSetup.md, README.md, CHANGELOG.md, LICENSE, LICENSE-NOTE.md, SECURITY.md
└── docs/                         # ARCHITECTURE.md, DATABASE.md, screenshots/
```

---

## 3. Database Architecture

Schema files (`supabase/schema.sql`, `supabase/migrations/0001_init.sql`, and `database/schema.sql`) are **strictly identical** and enforced by `npm run check:schema`. Whenever editing schema SQL, update all three identically and run `npm run check:schema`.

- **8 Tables:**
  - `profiles` (1:1 with `auth.users`, auto-created by `handle_new_user()` trigger; stores `plan_tier`, `stripe_customer_id`, `subscription_status`, `current_period_end`, `is_demo`, branding).
  - `projects` (owned by `user_id`; holds `public_slug`, `status`, `total_amount`, `currency`, `locked_at`, `approved_by_name`, `approved_at`, `signed_document_hash`, with `projects_approval_consistency` CHECK).
  - `scope_items` (`type` in `deliverable | out_of_scope`, `is_completed`, `sort_order`).
  - `milestones` (`title`, `amount`, `due_date`, `status` in `pending | in_progress | paid`, `sort_order`).
  - `change_orders` (`status` in `pending | approved | rejected`, `requested_by` in `agency | client`, `supersedes_id` linking revised quotes to declined orders with `change_orders_no_self_supersede` CHECK).
  - `audit_events` (`event_type` CHECK: `sent`, `viewed`, `approved`, `completed`, `project_reopened`, `milestone_paid`, `milestone_status_changed`, `change_requested`, `change_quoted`, `change_approved`, `change_rejected`; stores `document_hash`, salted `ip_hash`, `metadata` JSONB).
  - `stripe_events` (webhook idempotency primary key `id`).
  - `contact_messages` (`/contact` submissions with salted `ip_hash`).
- **Database Triggers & RPCs:**
  - `guard_project_integrity()`: blocks end-user JWTs from forging signature/lock columns or altering locked base terms (`title`, `summary`, `total_amount`, `currency`, `public_slug`).
  - `guard_locked_scope_items()` & `guard_locked_milestones()`: dedicated per-table trigger functions (avoiding PL/pgSQL `42703` column-binding errors) that freeze locked content/pricing while allowing `is_completed`, `status`, and `sort_order` updates.
  - `guard_change_order_integrity()`: ensures end-user inserts are `pending` `agency` proposals, validates `supersedes_id` references a `rejected` order on the same project, and blocks tampering with decided orders or `supersedes_id`.
  - `get_public_project(p_slug)`: `SECURITY DEFINER` read-only RPC returning curated non-draft JSON for `/p/[slug]` without exposing `user_id`, `client_email`, or billing IDs.
  - `decide_change_order_atomic(...)`: `service_role`-only RPC updating a change order and atomically inserting its matching `"Change order: <title>"` pending milestone in one transaction.
  - `owns_project(p_project_id)`: `SECURITY DEFINER` RLS helper avoiding recursive policies.

---

## 4. Authentication & Authorization Conventions

- **Session Refresh & Route Protection:** `proxy.ts` invokes `updateSession()` (`lib/supabase/proxy.ts`) on every matched request, redirecting unauthenticated `/dashboard/**` visits to `/login`.
- **Server Components & Server Actions:** Always call `getCurrentUser()` / `requireAuthUser()` (`supabase.auth.getUser()`, never trusting `getSession()` alone) and scope queries with `.eq("user_id", user.id)` in addition to PostgreSQL RLS.
- **No `service_role` in Client Code:** `lib/supabase/admin.ts` imports `"server-only"` and is strictly confined to Route Handlers and Server Actions requiring elevated access (client portal writes, audit events, webhooks, demo provisioning/reset, `/contact`).
- **Column-Level Privilege Protection:** `authenticated` users only have `UPDATE (full_name, agency_name, brand_color, currency)` on `profiles`. Never allow regular users to mutate `plan_tier` or `is_demo`.
- **Demo Sandbox Isolation:** `toggleDemoPlanAction` and `resetDemoWorkspaceAction` verify `profiles.is_demo === true` (and `toggleDemoPlanAction` additionally requires `!isStripeConfigured()`), returning HTTP `403` semantics otherwise.
- **Free vs Pro Gating (`lib/plans.ts`):**
  - Active projects (`status !== 'completed'`): Free limit is `3` (enforced on create, reopen, and duplicate).
  - Change orders per project: Free limit is `1` non-rejected change order regardless of source (`countCountedChangeOrders` / `canAddOrQuoteChangeOrder`), enforced on create, quote (`excludeId`), and declined-order revision. Clients can always submit requests via the portal.
  - Custom portal brand color: Pro only (Free stays `#4f46e5`).

---

## 5. Coding Conventions

- **Next.js 16 Cache Components:** Dynamic SSR helpers (`lib/supabase/server.ts`) call `await connection()` / `io()` cleanly; client hooks like `usePathname()` and `useSearchParams()` must sit inside a `<Suspense>` boundary so partial prerendering succeeds during `next build`.
- **Validation & Return Envelopes:** Validate every Server Action and Route Handler input with Zod schemas from `lib/validations.ts`. Return uniform `{ ok: true, ... }` or `{ ok: false, error, fieldErrors?, code? }` payloads.
- **Pure Logic in `lib/`:** Keep business rules, calculations, reconciliation, and formatting in pure modules (`lib/plans.ts`, `lib/project-rules.ts`, `lib/projects.ts`, `lib/proposal-reconcile.ts`, `lib/audit-helpers.ts`, `lib/format.ts`, `lib/site-config.ts`) so they are unit-testable with Vitest.
- **Formatting & Copy:**
  - Format all dates/timestamps explicitly in UTC via `formatDate`, `formatDateTime`, and `formatUtcTimestamp` (`lib/format.ts`).
  - Use `pluralize(count, singular, plural?)` from `lib/format.ts` for all count+noun UI text.
  - Never display internal environment variable names (`AI_API_KEY`, `STRIPE_SECRET_KEY`, `SUPABASE_*`) or raw bracket placeholders (`[COMPANY NAME]`) in end-user UI.
  - Never claim proposals are "legally binding" — use accurate phrasing ("signed and locked with a timestamped SHA-256 audit trail").
- **Optimistic UI:** Keep shared optimistic state in single-source-of-truth wrappers (`ProjectDetailWorkspace`, `DashboardWorkspace`, `lib/optimistic-deletes.ts`) so stat cards and rows update in the same render frame without `setState`-in-`useEffect` anti-patterns.

---

## 6. Environment Configuration

- All environment variables are documented with placeholder values and comments in `.env.example` and `HowToSetup.md`.
- Access env vars through `lib/env.ts` (server/shared) and `lib/site-config.ts` (public legal/company identity).
- `instrumentation.ts` runs `validateProductionEnv()` on production server boot, failing fast if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing/placeholders.
- Optional integrations (Stripe, Resend, AI LLM keys, Upstash Redis) must continue to degrade cleanly without throwing when omitted.

---

## 7. Testing & Quality Commands

Run these before committing or releasing:

```bash
npm run check:schema   # Verify byte-for-byte parity of supabase/ and database/ SQL files
npm run check:hygiene  # Scan tracked files for forbidden artifacts or real secrets
npm run typecheck      # Runs `next typegen && tsc --noEmit` (works on a clean checkout)
npm run lint           # Runs ESLint (eslint-config-next)
npm test               # Runs Vitest unit & mocked integration tests (tests/unit/*.test.ts)
npm run build          # Production Next.js 16 build (Turbopack + static/PPR checks)
npm run test:e2e       # Playwright Chromium suite against `next start` (incl. 0-CSP-violation check)
npm audit              # Confirm 0 high/critical dependency vulnerabilities
npm run package:zip    # Build clean Vibe96 submission ZIP from Git HEAD
```

---

## 8. Deployment Workflow

- Full deployment instructions for **VPS (systemd + Nginx)**, **Docker / Docker Compose**, and **Vercel** live in [`HowToSetup.md`](HowToSetup.md).
- **CI (`.github/workflows/ci.yml`):** Runs `npm ci`, `check:schema`, `check:hygiene`, `typecheck`, `lint`, `test`, and `build` on every push and pull request using Node.js 22.
- **Database migrations:** Keep `supabase/schema.sql`, `supabase/migrations/0001_init.sql`, and `database/schema.sql` identical. Apply changes to production Supabase using idempotent DDL (`if not exists`, `create or replace`).
- **Latency:** Align your deployment region (e.g., Vercel Function Region) with your Supabase database region (`sin1` for `ap-southeast-1`, `iad1` for `us-east-1`, `fra1` for `eu-central-1`). Do not hardcode `"regions"` in `vercel.json`.
- **Scheduled cleanup:** `vercel.json` triggers `/api/cron/cleanup-demo` daily (`0 3 * * *`) with `CRON_SECRET`; configure an equivalent cron job on VPS/Docker hosts when `ENABLE_DEMO_LOGIN=true`.

---

## 9. Public Portal Security Model

The Client Approval Portal (`/p/[slug]`) is **intentionally no-login** so agency clients can review, sign, and decide change orders without creating an account. Security relies on layered controls:

1. **No direct table access for `anon`:** `revoke all` on all application tables for `anon`. Reads go exclusively through `public.get_public_project(p_slug)`, which excludes `draft` projects and omits `user_id`, `client_email`, Stripe IDs, and raw/hashed IPs.
2. **Robots & framing protection:** `/p/[slug]` sets `robots: { index: false, follow: false }`, `/p/` is disallowed in `app/robots.ts`, and `X-Frame-Options: DENY` prevents clickjacking.
3. **Unguessable 128-bit slugs + rate limiting:** Slugs include a 128-bit cryptographically random base36 suffix (16 CSPRNG bytes, zero modulo bias via `generatePublicSlug`), and all portal POST routes enforce per-IP+slug rate limits (`lib/rate-limit.ts`).
4. **Strict Zod + state-machine validation:** `approve`, `change-orders`, and `decision` routes validate inputs with Zod, enforce pure guards (`canApproveProposal`, `canRequestChangeOrder`, `canDecideChangeOrder`), and perform atomic server-side writes (`status = 'sent' AND locked_at IS NULL` or `decide_change_order_atomic` with `FOR UPDATE` locking).
5. **Explicit signer consent & tamper-evident audit trail:** Proposal sign-off requires an unchecked consent checkbox and empty name input by default; change-order decisions also start empty and require typing a name. Signatures compute a canonical JSON SHA-256 hash (`lib/audit-helpers.ts`) stored on `projects.signed_document_hash` and `audit_events` alongside salted IP hashes (`AUDIT_SALT`).
