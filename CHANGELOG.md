# Changelog

All notable changes to ScopeDesk are documented in this file.

## [1.6.0] - 2026-12-09 (Phases 11–12 & Commercial Packaging)
### Fixed
- **Locked milestone status regression (PostgreSQL `42703`)**: Split `guard_locked_scope()` into dedicated per-table triggers `guard_locked_scope_items()` and `guard_locked_milestones()`, and added structured server-side error logging + safe error code mapping in `updateMilestoneStatusAction`.
- **Free-tier change-order limit consistency**: Enforced `canAddOrQuoteChangeOrder` across creating, quoting client requests, and revising declined change orders (counting all non-rejected orders regardless of source while allowing clients to continue submitting requests).
- **Seeded demo signature consistency**: Seeded signed demo projects now compute canonical SHA-256 `signed_document_hash` values and insert matching `audit_events` (`sent`, `viewed`, `approved`, plus change-order and `completed` events), guarded by `assertValidSeedWorkspace()`.
- **Portal change-order decision form & Signature Certificate badge**: Removed prefilled decider name (requiring clients to type their name) and aligned the certificate badge (`SHA-256 Verified` vs `Signature Recorded`) with actual hash presence.
- **Completed project read-only enforcement & tooltips**: Enforced read-only deliverables, milestones, and proposal mutations on `completed` projects in UI and server actions, fixed disabled tooltips on **New Change Order**, unified pluralization via `pluralize()`, added `$0` proposal confirmation prompts, and added unsaved-changes warnings on the Settings form.

### Added
- **Declined change order revision ("Revise and re-send")**: Added `change_orders.supersedes_id` (with self-reference check and trigger protection), `reviseChangeOrderAction`, and `ReviseChangeOrderDialog`, preserving declined history and counting revisions only once against the Free limit.
- **Extended audit trail**: Added `milestone_paid`, `milestone_status_changed`, and `project_reopened` events to `audit_events` with human-readable timeline labels and icons.
- **Unified optimistic UI & live refresh**: Added single-source-of-truth `ProjectDetailWorkspace` and `DashboardWorkspace` so `"Paid to date"`, deliverable stats, and optimistic project deletes update in the same render frame; added 15-second tab-visible dashboard polling (`FocusRefresher`); overlapped `verifyOtp` with demo workspace seeding.
- **Route-level loading skeletons**: Added/upgraded skeleton loading states for `/dashboard`, `/dashboard/projects/[id]`, `/dashboard/billing`, and `/p/[slug]`.
- **Environment-driven legal & site configuration (`lib/site-config.ts`)**: Replaced raw bracket placeholders on `/privacy`, `/terms`, `/contact`, footer, and emails with `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_JURISDICTION`, and neutral fallbacks; reworded AI disclosure to a neutral collapsible `"About this draft"` note.
- **Commercial packaging & setup compliance**: Added `HowToSetup.md` (VPS, Docker, and Vercel), `LICENSE-NOTE.md`, production `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `database/schema.sql` & `database/seed.sql` parity copies, `scripts/check-archive-hygiene.mjs`, `scripts/package-zip.mjs`, real product screenshots in `docs/screenshots/`, and expanded `AGENTS.md`.

## [1.5.0] - 2026-12-09 (Phases 8–10 — Data Integrity, Smart Drafting & Trust)
### Added
- **Non-destructive proposal editing (`lib/proposal-reconcile.ts`)**: Upserts existing deliverables and milestones by ID to preserve completion/paid status, blocking removal of already-paid milestones.
- **Atomic change-order approval RPC (`decide_change_order_atomic`)**: Approving a change order atomically appends a matching pending milestone (`Change order: <title>`) so milestone sum always equals the revised contract total.
- **Deterministic smart template AI drafter (`lib/ai/fallback-drafter.ts`)**: Intent classification (website, branding, mobile app, marketing/SEO, video, copywriting, e-commerce, generic) with budget/page/deadline extraction and 40/30/30 milestone splitting.
- **Trust & account recovery**: Added `/privacy`, `/terms`, `/contact` (`contact_messages` table), `/sitemap`, `/forgot-password`, `/reset-password`, Settings password change, signup Terms/Privacy consent checkbox, portal e-signature consent line, and 3 starter proposal templates (`Website`, `Branding`, `App MVP`).
- **CSP & CI verification**: Runtime `proxy.ts` CSP verified with 0 violations in Chromium via Playwright, `npm run check:schema` in CI, and `next typegen && tsc --noEmit` for clean-clone typechecks.

## [1.4.0] - 2026-12-09 (Phase 7 — Buyer Proof of Quality)
### Added
- **Unit tests (`tests/unit/`)**: Vitest suite covering Zod schemas, plan limits, deterministic AI fallback drafter, rate limiting (in-memory & Upstash Redis), canonical SHA-256 audit hashing & state guards, and contract total/money helpers.
- **Playwright E2E tests (`tests/e2e/scopedesk.spec.ts`)**: Public landing/login checks plus full demo sandbox -> AI fallback -> send -> client portal sign -> lock -> change order approval flow (skipped gracefully when live Supabase credentials are absent).
- **CI workflow (`.github/workflows/ci.yml`)**: Runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` on every push and pull request.
- **Marketplace documentation**: `LICENSE` (single-buyer commercial license), `SECURITY.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md` (with Mermaid signing sequence diagram), `docs/screenshots/README.md`, and upgraded `README.md`.
- **Supabase migrations & seed**: Split schema into `supabase/migrations/0001_init.sql` alongside one-file `supabase/schema.sql`, plus optional `supabase/seed.sql`.

## [1.3.0] - 2026-12-09 (Phase 6 — Production Hardening)
### Added
- Optional **Upstash Redis REST** rate limiter in `lib/rate-limit.ts` with automatic in-memory fallback.
- Security headers in `next.config.ts` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- Stripe webhook idempotency (`stripe_events`), `invoice.payment_failed` / `past_due` grace state with billing warning banner, and `profiles.current_period_end` display.
- Zod production startup env validation (`lib/env.ts`, `instrumentation.ts`) and `/api/health` endpoint.
- SEO assets: `app/robots.ts`, `app/sitemap.ts`, generated `app/opengraph-image.tsx`, and `noindex` on `/p/[slug]`.
- Server-enforced Free-tier duplicate/reopen checks with upgrade prompts (`duplicateProjectAction`).

### Changed
- Removed `cn` and `next-themes` packages; implemented `cn()` in `lib/utils.ts` using `clsx` + `tailwind-merge` and moved `shadcn` to `devDependencies`.

## [1.2.0] - 2026-12-09 (Phase 5 — Email Delivery & Audit Trail)
### Added
- Optional **Resend** transactional email delivery (`lib/email/send.ts`, `lib/email/template.ts`, `lib/email/notifications.ts`) with inline CSS, plain-text fallback, and a "Copy link" toast fallback when unconfigured.
- `audit_events` table (service-role write only, owner `SELECT` RLS) and `projects.signed_document_hash`.
- Canonical JSON SHA-256 scope snapshots, salted IP hashing (`AUDIT_SALT`), deduplicated daily `viewed` tracking, **Activity & Audit Trail** dashboard timeline, and printable **Signature Certificate** on `/p/[slug]`.

## [1.1.0] - 2026-12-09 (Phase 4 — Isolated Demo Sandboxes)
### Added
- Per-visitor isolated demo sandboxes (`profiles.is_demo`, random `demo-<hex>@demo.scopedesk.invalid`, server-side OTP exchange).
- Per-IP rate limiting (5/hour), 200 live demo user cap, `/api/cron/cleanup-demo` (24-hour TTL), and daily `vercel.json` cron.
- Restricted `toggleDemoPlanAction` strictly to `is_demo = true` profiles when Stripe is unconfigured.
- Slim **Demo sandbox** banner (Reset + Create my own account) and one-click **Try the client view** button.

## [1.0.0] - 2026-12-08 (Phases 1–3 — Core SaaS Release)
### Added
- Proposal builder with In-Scope Deliverables, Out-of-Scope Shield, and Payment Milestones.
- Database-enforced scope-lock triggers, public `/p/[slug]` Client Approval Portal, and priced change-order workflow.
- AI Scope Drafter (Gemini / OpenAI / deterministic Demo Template fallback).
- Free & Pro Stripe subscriptions, agency settings, branding accent picker, and printable scope PDFs.
