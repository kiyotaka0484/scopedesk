# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in ScopeDesk, please report it privately rather than opening a public GitHub issue.

- **Contact:** `[security@yourdomain.com]` (replace with your maintainer security inbox after purchase)
- **Include:** steps to reproduce, affected route/action/table, and any proof-of-concept payload.
- **Response target:** initial acknowledgment within 48 hours and a coordinated fix before public disclosure.

## Built-in Security Controls

ScopeDesk implements defense-in-depth across the Next.js server and PostgreSQL/Supabase layers:

1. **Row Level Security & Column-Level Privileges (`supabase/schema.sql`)**
   - `projects`, `scope_items`, `milestones`, and `change_orders` restrict CRUD to rows owned by `auth.uid()`.
   - `profiles` restricts `authenticated` updates to `(full_name, agency_name, brand_color, currency)` — users cannot self-modify `plan_tier`, `stripe_customer_id`, `subscription_status`, `current_period_end`, or `is_demo`.
   - `audit_events` permits `SELECT` for project owners only; inserts come exclusively from trusted server handlers using `SUPABASE_SERVICE_ROLE_KEY`.
   - `stripe_events` has RLS enabled with no `anon`/`authenticated` grants.

2. **Database Scope-Lock Triggers**
   - `guard_project_integrity`, `guard_locked_scope`, and `guard_change_order_integrity` reject client-JWT attempts to forge approval timestamps, hashes, or edit locked deliverables/pricing.

3. **Public Portal Isolation**
   - Anonymous clients never query tables directly; `/p/[slug]` reads only curated non-draft fields via the `SECURITY DEFINER` function `get_public_project(p_slug)` (omitting `user_id`, `client_email`, and billing metadata).
   - Client signatures and change-order decisions are validated with Zod, checked against state guards, and written server-side with canonical SHA-256 document hashes and salted IP hashes (`AUDIT_SALT`).

4. **HTTP & Webhook Hardening**
   - `next.config.ts` enforces `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`.
   - `/api/stripe/webhook` verifies Stripe signatures (`constructEvent`) and deduplicates event IDs in `stripe_events`.
   - `/api/cron/cleanup-demo` requires `Authorization: Bearer <CRON_SECRET>` verified with SHA-256 + `crypto.timingSafeEqual`.
