# ScopeDesk Architecture

ScopeDesk is built on **Next.js 16.5 (App Router + Cache Components)**, **Supabase (PostgreSQL, Auth, RLS, Triggers, RPC)**, and **Stripe**, with optional **Resend** transactional email and **Upstash Redis** rate limiting.

---

## 1. High-Level Request & Data Flow

- **Marketing & Public Pages (`/`, `/login`, `/signup`)**: Server-rendered / partially prerendered with security headers applied globally in `next.config.ts`.
- **Agency Workspace (`/dashboard/**`)**: Protected by Next.js 16 `proxy.ts` (`updateSession`) and per-component `supabase.auth.getUser()` checks. Mutations run as Zod-validated Server Actions (`app/dashboard/actions.ts`) using the caller's Supabase JWT so PostgreSQL RLS enforces ownership on every row.
- **Public Client Portal (`/p/[slug]`)**: No login required. Reads non-draft proposals exclusively through the `SECURITY DEFINER` SQL function `public.get_public_project(p_slug)`, which strips internal fields (`user_id`, `client_email`, Stripe IDs, and hashed client IPs).
- **Client Portal Mutations (`/api/portal/[slug]/**`)**: Zod-validated Route Handlers backed by `SUPABASE_SERVICE_ROLE_KEY` (`lib/supabase/admin.ts`) after rate-limiting (`lib/rate-limit.ts`) and pure state-machine verification (`lib/audit-helpers.ts`).

---

## 2. Database Security Model & Scope-Lock Triggers

> For the complete table reference, RLS policies, column-level grants, `SECURITY DEFINER` RPCs, and foreign key index matrix, see **[`docs/DATABASE.md`](DATABASE.md)**.

| Table | `anon` Access | `authenticated` Access | `service_role` Access |
| --- | --- | --- | --- |
| `profiles` | None | `SELECT` own row; `UPDATE (full_name, agency_name, brand_color, currency)` only | Full (webhooks, demo seeding) |
| `projects` | None (`get_public_project` RPC only) | CRUD own rows (blocked on locked terms by trigger) | Full (client signature lock) |
| `scope_items` | None | CRUD on own unlocked projects; toggle `is_completed` / reorder when locked | Full |
| `milestones` | None | CRUD on own unlocked projects; update `status` / reorder when locked | Full |
| `change_orders` | None | Create `agency` pending orders; quote client requests; revise declined; delete pending | Full (client decision & request) |
| `audit_events` | None | `SELECT` on own projects | Insert-only audit trail |
| `stripe_events` | None | None | Insert/delete idempotency log |
| `contact_messages` | None | None | Insert public `/contact` messages |

### Database Triggers (`database/schema.sql`)

- **`guard_project_integrity()`**: Prevents end-user JWTs from modifying `locked_at`, `approved_at`, `approved_by_name`, or `signed_document_hash`, and blocks edits to `title`, `summary`, `total_amount`, `currency`, or `public_slug` once `locked_at IS NOT NULL`.
- **`guard_locked_scope_items()` & `guard_locked_milestones()`**: Dedicated per-table triggers freezing `scope_items` (`title`, `description`, `type`) and `milestones` (`title`, `amount`, `due_date`) once the parent project is locked, while still allowing the agency to check off deliverables and advance milestone payment statuses.
- **`guard_change_order_integrity()`**: Prevents end-user JWTs from approving/rejecting change orders, validates `supersedes_id` revisions, and blocks altering decided change orders.

---

## 3. End-to-End Signing & Change-Order Flow

```mermaid
sequenceDiagram
  autonumber
  actor Agency as Agency Owner
  participant Dash as Dashboard (/dashboard)
  participant DB as Supabase PostgreSQL
  actor Client as Client Browser
  participant Portal as Client Portal (/p/[slug])

  Agency->>Dash: Create proposal (Deliverables, Out-of-Scope, Milestones)
  Dash->>DB: INSERT projects (status='draft'), scope_items, milestones (RLS)
  Agency->>Dash: Click "Send to client"
  Dash->>DB: UPDATE status='sent' + INSERT audit_events('sent')
  Dash-->>Client: Optional Resend email with /p/[slug] link (or Copy link fallback)

  Client->>Portal: GET /p/[slug]
  Portal->>DB: RPC get_public_project(slug)
  Portal-->>DB: after() -> deduplicated daily audit_events('viewed', ip_hash)

  Client->>Portal: POST /api/portal/[slug]/approve (signerName, agreed=true)
  Portal->>Portal: Build canonical JSON snapshot & SHA-256 hash
  Portal->>DB: service_role UPDATE status='approved', locked_at, signed_document_hash
  Portal->>DB: INSERT audit_events('approved', document_hash, ip_hash)
  Portal-->>Agency: after() -> Best-effort email notification
  Note over DB: Scope-lock triggers freeze base terms, deliverables & milestones

  Agency->>Dash: Create priced Change Order (added_amount, added_days)
  Dash->>DB: INSERT change_orders (status='pending', requested_by='agency')
  Client->>Portal: POST /api/portal/[slug]/change-orders/[id]/decision
  Portal->>DB: service_role UPDATE status='approved' + INSERT audit_events('change_approved')
  Portal-->>Agency: Revised contract total updates & owner notified
```

---

## 4. Isolated Demo Sandbox Lifecycle

1. Clicking **Enter Demo Workspace** calls `demoSignInAction` (`app/(auth)/actions.ts`), enforcing a per-IP rate limit (`5/hour`) and a live sandbox cap (`200` `is_demo = true` profiles).
2. `provisionDemoLogin` (`lib/demo/session.ts`) creates a passwordless user (`demo-<hex>@demo.scopedesk.invalid`, `email_confirm: true`), seeds 3 realistic projects (`lib/demo/seed.ts`), sets `profiles.is_demo = true`, and exchanges a single-use server-minted OTP (`generateLink` + `verifyOtp`).
3. Demo users can reset their sandbox anytime via **Reset demo data** or simulate Pro upgrades when Stripe keys are absent (`toggleDemoPlanAction` rejects non-demo users with `403`).
4. `vercel.json` triggers `GET /api/cron/cleanup-demo` daily (`0 3 * * *`) with `Authorization: Bearer <CRON_SECRET>` to delete demo accounts older than 24 hours (cascading all workspace rows).
