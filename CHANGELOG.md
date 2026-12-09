# Changelog

All notable changes to ScopeDesk are documented in this file.

## [1.4.0] - 2026-12-09 (Phase 7 — Buyer Proof of Quality)
### Added
- **Unit tests (`tests/unit/`)**: 30 Vitest tests covering Zod schemas, plan limits, deterministic AI fallback drafter, rate limiting (in-memory & Upstash Redis), canonical SHA-256 audit hashing & state guards, and contract total/money helpers.
- **Playwright E2E tests (`tests/e2e/scopedesk.spec.ts`)**: Public landing/login checks plus full demo sandbox -> AI fallback -> send -> client portal sign -> lock -> change order approval flow (skipped gracefully when live Supabase credentials are absent).
- **CI workflow (`.github/workflows/ci.yml`)**: Runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` on every push and pull request.
- **Marketplace documentation**: `LICENSE` (single-buyer commercial license), `SECURITY.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md` (with Mermaid signing sequence diagram), `docs/screenshots/README.md`, and upgraded `README.md`.
- **Supabase migrations & seed**: Split schema into `supabase/migrations/0001_init.sql` alongside one-file `supabase/schema.sql`, plus optional `supabase/seed.sql`.

## [1.3.0] - 2026-12-09 (Phase 6 — Production Hardening)
### Added
- Optional **Upstash Redis REST** rate limiter in `lib/rate-limit.ts` with automatic in-memory fallback.
- Security headers in `next.config.ts` (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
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
