# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in ScopeDesk, please report it privately rather than opening a public GitHub issue.

- **Contact:** Configure `NEXT_PUBLIC_SUPPORT_EMAIL` (and replace this placeholder with your maintainer security inbox after purchase)
- **Include:** steps to reproduce, affected route/action/table, and any proof-of-concept payload.
- **Response target:** initial acknowledgment within 48 hours and a coordinated fix before public disclosure.

---

## Security Model at a Glance

Every mutating Route Handler (`app/api/**/route.ts`) and Server Action (`app/dashboard/actions.ts`, `app/(auth)/actions.ts`) carries an explicit `// AUTH:` declaration verified by unit test ([`tests/unit/security-auth-guards.test.ts`](tests/unit/security-auth-guards.test.ts)).

| Mutating Endpoint / Action | Who May Call It | Authorization & Integrity Guard | Enforced In |
| --- | --- | --- | --- |
| `createProjectAction` | Signed-in agency user | `supabase.auth.getUser()`, Zod schema, RLS insert (`user_id = auth.uid()`), Free/Pro active project limit | `app/dashboard/actions.ts`, `app/dashboard/_actions/projects.ts` |
| `updateProjectAction`, `deleteProjectAction`, `updateProjectStatusAction`, `duplicateProjectAction` | Signed-in project owner | `requireOwnedProject(projectId)` (`getUser()` + `.eq("id", ...).eq("user_id", user.id)`), RLS, DB scope-lock triggers, completion/plan guards | `lib/auth/require-owned-project.ts`, `app/dashboard/_actions/projects.ts` |
| `toggleScopeItemAction`, `updateMilestoneStatusAction` | Signed-in project owner | `requireOwnedProject(projectId)`, RLS, approved/read-only state rules (`lib/project-rules.ts`), DB lock triggers; service-role audit write runs only after ownership & update succeed | `lib/auth/require-owned-project.ts`, `app/dashboard/_actions/execution.ts` |
| `createChangeOrderAction`, `quoteChangeOrderAction`, `reviseChangeOrderAction`, `deleteChangeOrderAction` | Signed-in project owner | `requireOwnedProject(projectId)`, RLS, `guard_change_order_integrity`, declined revision check, Free/Pro change-order allowance | `lib/auth/require-owned-project.ts`, `app/dashboard/_actions/change-orders.ts` |
| `updateProfileSettingsAction`, `changePasswordAction` | Signed-in workspace user | `supabase.auth.getUser()`, RLS + column-level `UPDATE` grant, Pro branding guard; password change verifies current password and blocks `is_demo` accounts | `app/dashboard/_actions/account.ts` |
| `resetDemoWorkspaceAction`, `toggleDemoPlanAction` | Signed-in demo sandbox user (`is_demo = true`) | `supabase.auth.getUser()` + `profiles.is_demo === true` (`403` otherwise); `toggleDemoPlanAction` additionally requires Stripe unconfigured and scopes admin update to `id = user.id AND is_demo = true` | `app/dashboard/_actions/account.ts` |
| `signOutAction`, `leaveDemoToSignupAction` | Signed-in user | Clears caller's own Supabase Auth session cookie via `supabase.auth.signOut()` | `app/dashboard/_actions/account.ts` |
| `signInAction`, `signUpAction`, `forgotPasswordAction`, `resetPasswordAction`, `demoSignInAction` | Public (except `resetPasswordAction` requires recovery session) | Zod validation, Terms consent on signup, per-IP rate limit on recovery (`5/15m`) & demo creation (`5/hr` + `200` live cap), non-enumerating recovery response, recovery `getUser()` check | `app/(auth)/actions.ts`, `lib/demo/session.ts` |
| `POST /api/ai/draft-scope` | Signed-in user | `supabase.auth.getUser()` (`401` if unauthenticated), per-user+IP rate limit (`20/5m`), Zod input/output validation | `app/api/ai/draft-scope/route.ts` |
| `POST /api/stripe/checkout` | Signed-in user | `supabase.auth.getUser()` (`401` if unauthenticated), per-user+IP rate limit (`10/m`), Zod validation, server-owned Stripe session | `app/api/stripe/checkout/route.ts` |
| `POST /api/stripe/webhook` | Stripe servers | Stripe HMAC signature (`stripe.webhooks.constructEvent`), insert-first idempotency in `stripe_events`, scoped profile updates (`id` or `UNIQUE stripe_customer_id`) | `app/api/stripe/webhook/route.ts` |
| `GET` / `POST /api/cron/cleanup-demo` | Scheduled cron runner | `Authorization: Bearer <CRON_SECRET>` verified with SHA-256 `crypto.timingSafeEqual`; strictly deletes `is_demo = true AND created_at < now() - 24h` | `app/api/cron/cleanup-demo/route.ts`, `lib/demo/session.ts` |
| `POST /api/portal/[slug]/approve` | Client holding capability URL *(public by design)* | 128-bit random capability slug (`publicSlugSchema`), rate limit (`10/m/IP+slug`), Zod consent validation, `canApproveProposal` guard, atomic update scoped to `id + public_slug + status='sent' + locked_at IS NULL`, SHA-256 hash + audit event | `app/api/portal/[slug]/approve/route.ts` |
| `POST /api/portal/[slug]/change-orders` | Client holding capability URL *(public by design)* | 128-bit random capability slug, rate limit (`10/m/IP+slug`), Zod validation, `canRequestChangeOrder` (`approved` only), audit event | `app/api/portal/[slug]/change-orders/route.ts` |
| `POST /api/portal/[slug]/change-orders/[orderId]/decision` | Client holding capability URL *(public by design)* | 128-bit random capability slug, explicit `order.project_id === project.id` check, rate limit (`15/m/IP+slug`), Zod validation, `canDecideChangeOrder`, `decide_change_order_atomic` row-locked RPC, audit event | `app/api/portal/[slug]/change-orders/[orderId]/decision/route.ts` |
| `POST /api/contact` | Public visitor *(public by design)* | Per-IP rate limit (`5/10m`), Zod validation, salted IP hash, write-only insert into `contact_messages` (no public read grants) | `app/api/contact/route.ts` |

### Why Public Portal Endpoints Have No Login

Agency clients intentionally do not create ScopeDesk accounts so proposal sign-off remains frictionless. Unauthorized access and tampering are prevented through layered controls:

1. **128-bit unbiased capability URL:** `generatePublicSlug()` (`lib/projects.ts`) appends 16 CSPRNG bytes converted bijectively to 25 lowercase base36 characters (zero modulo bias). Draft projects are never exposed.
2. **Zero direct `anon` table access:** `anon` has `REVOKE ALL` on every table; reads pass exclusively through the curated `SECURITY DEFINER` RPC `get_public_project(p_slug)`.
3. **Rate limiting, Zod, and server-side state machine:** Every portal write enforces per-IP+slug rate limits (`lib/rate-limit.ts`), strict Zod schemas (`lib/validations.ts`), relationship checks (`order.project_id === project.id`), and atomic state guards (`status = 'sent' AND locked_at IS NULL` or `FOR UPDATE` inside `decide_change_order_atomic`).
4. **Tamper-evident audit trail:** Every signature and change-order decision records a canonical JSON SHA-256 document hash and salted IP hash (`AUDIT_SALT`) in append-only `audit_events`.

---

## Built-in Security Controls

1. **Row Level Security & Column-Level Privileges ([`database/schema.sql`](database/schema.sql) / [`docs/DATABASE.md`](docs/DATABASE.md))**
   - `projects`, `scope_items`, `milestones`, and `change_orders` restrict CRUD to rows owned by `auth.uid()`.
   - `profiles` restricts `authenticated` updates to `(full_name, agency_name, brand_color, currency)` — users cannot self-modify `plan_tier`, `stripe_customer_id`, `subscription_status`, `current_period_end`, or `is_demo`.
   - `audit_events` permits `SELECT` for project owners only; inserts come exclusively from trusted server handlers using `SUPABASE_SERVICE_ROLE_KEY`.
   - `stripe_events` and `contact_messages` have RLS enabled with zero `anon`/`authenticated` grants.
2. **Database Scope-Lock Triggers**
   - `guard_project_integrity`, `guard_locked_scope_items`, `guard_locked_milestones`, and `guard_change_order_integrity` reject client-JWT attempts to forge approval timestamps/hashes or edit locked deliverables/pricing.
3. **Explicit Ownership-First & Scoped Service-Role Writes**
   - Every workspace action accepting a project or child ID invokes `requireOwnedProject()` before touching child tables or invoking any `createAdminClient()` audit write.
   - Every `createAdminClient()` write is explicitly documented and scoped by primary key plus owning `user_id` / `project_id` / `public_slug` / `is_demo = true`.
4. **HTTP & Webhook Hardening**
   - `proxy.ts` (`lib/security/csp.ts`) sets runtime `Content-Security-Policy`; `next.config.ts` enforces `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`.

---

## Dependency & Vulnerability Audit Log

- **Audit Date:** `2026-12-10` (ScopeDesk `v1.6.1`, all `dependencies` and `devDependencies` pinned to exact versions in `package.json` + `package-lock.json`)
- **`npm audit`:** `found 0 vulnerabilities` (`0` critical, `0` high, `0` moderate, `0` low across 574 packages)
- **`npm audit --omit=dev`:** `found 0 vulnerabilities` (`0` critical, `0` high, `0` moderate, `0` low across production dependencies)
- **`npm ls next react`:** Single deduplicated `next@16.5.1` and `react@19.3.1` across all dependents (`@base-ui/react@1.9.0`, `geist@1.9.2`, `lucide-react@1.89.0`, `react-dom@19.3.1`, `sonner@2.0.8`).
