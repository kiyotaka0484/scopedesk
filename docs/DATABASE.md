# ScopeDesk Database Reference

Canonical schema file: [`database/schema.sql`](../database/schema.sql) (kept byte-for-byte identical to [`supabase/schema.sql`](../supabase/schema.sql) and [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql), enforced by `npm run check:schema`).

---

## 1. Parameterized Query Guarantee

All application database reads and writes go exclusively through the typed Supabase JavaScript client (`@supabase/supabase-js`) or parameterized PostgreSQL RPC calls (`supabase.rpc("get_public_project", ...)` and `supabase.rpc("decide_change_order_atomic", ...)`).

- **Verified by grep (`2026-12-10`):** Scanning `app/`, `components/`, and `lib/` for string-concatenated SQL (`SELECT`/`INSERT INTO`/`UPDATE ... SET`/`DELETE FROM` with `${...}` template interpolation) found **0 matches**.
- All user-supplied parameters are validated with Zod (`lib/validations.ts`) before reaching PostgreSQL.

---

## 2. Tables & Columns of Note

| Table | Purpose | Key Columns & Constraints |
| --- | --- | --- |
| `public.profiles` | 1:1 workspace profile for each Supabase Auth user | `id` (PK, FK → `auth.users.id` `ON DELETE CASCADE`), `full_name`, `agency_name`, `brand_color` (`^#[0-9A-Fa-f]{6}$`), `currency` (`^[A-Z]{3}$`), `plan_tier` (`free \| pro`), `stripe_customer_id` (`UNIQUE`), `subscription_status` (`active \| trialing \| past_due \| canceled \| unpaid`), `current_period_end`, `is_demo` (`boolean default false`) |
| `public.projects` | Proposals and active/completed client projects | `id` (PK), `user_id` (FK → `profiles.id` `ON DELETE CASCADE`), `public_slug` (`UNIQUE`, `^[a-z0-9][a-z0-9-]{7,119}$` — 128-bit unbiased random suffix), `client_name`, `client_email`, `title`, `summary`, `status` (`draft \| sent \| approved \| completed`), `total_amount` (`numeric(12,2) >= 0`), `currency`, `locked_at`, `approved_by_name`, `approved_at`, `signed_document_hash`, CHECK `projects_approval_consistency` |
| `public.scope_items` | In-scope deliverables and Out-of-Scope Shield exclusions | `id` (PK), `project_id` (FK → `projects.id` `ON DELETE CASCADE`), `title`, `description`, `type` (`deliverable \| out_of_scope`), `is_completed`, `sort_order`, CHECK `scope_items_completion_only_deliverables` (only deliverables may be marked complete) |
| `public.milestones` | Payment schedule rows tied to a project | `id` (PK), `project_id` (FK → `projects.id` `ON DELETE CASCADE`), `title`, `amount` (`numeric(12,2) >= 0`), `due_date`, `status` (`pending \| in_progress \| paid`), `sort_order` |
| `public.change_orders` | Priced add-ons, client requests, and revised quotes | `id` (PK), `project_id` (FK → `projects.id` `ON DELETE CASCADE`), `supersedes_id` (FK → `change_orders.id` `ON DELETE SET NULL`), `title`, `description`, `added_amount`, `added_days` (`0..3650`), `status` (`pending \| approved \| rejected`), `requested_by` (`agency \| client`), `requester_name`, `approved_by_name`, `approved_at`, CHECK `change_orders_decision_consistency`, CHECK `change_orders_no_self_supersede` |
| `public.audit_events` | Append-only tamper-evident activity and signature trail | `id` (PK), `project_id` (FK → `projects.id` `ON DELETE CASCADE`), `event_type` (11 allowed types: `sent`, `viewed`, `approved`, `completed`, `project_reopened`, `milestone_paid`, `milestone_status_changed`, `change_requested`, `change_quoted`, `change_approved`, `change_rejected`), `actor_name`, `ip_hash` (salted SHA-256), `user_agent`, `document_hash` (canonical JSON SHA-256), `metadata` (`jsonb`), `created_at` |
| `public.stripe_events` | Stripe webhook idempotency ledger | `id` (PK — Stripe event ID), `event_type`, `processed_at` |
| `public.contact_messages` | Public `/contact` inquiry archive | `id` (PK), `name`, `email`, `subject`, `message`, `ip_hash`, `user_agent`, `created_at` |

---

## 3. Row Level Security (RLS) Policies & Column-Level Grants

RLS is enabled on **all 8 tables**. Anonymous browser clients (`anon`) have **zero direct table access** (`REVOKE ALL` on every table).

| Table | `anon` Grants | `authenticated` Grants & RLS Policy (Plain Words) | `service_role` |
| --- | --- | --- | --- |
| `profiles` | None | `SELECT` own row (`id = auth.uid()`); `UPDATE` restricted by column-level grant to **`(full_name, agency_name, brand_color, currency)` only** — users cannot modify `plan_tier`, `stripe_customer_id`, `subscription_status`, `current_period_end`, or `is_demo`. No direct `INSERT`/`DELETE`. | Full (Stripe webhooks, demo provisioning/cleanup) |
| `projects` | None | `SELECT`, `INSERT`, `UPDATE`, `DELETE` only on rows where `user_id = auth.uid()`. Integrity trigger blocks modifying locked base terms or forging approval fields. | Full (client signature lock, demo seed/reset) |
| `scope_items` | None | `ALL` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) only when `public.owns_project(project_id)` is true. Lock trigger freezes `title`/`description`/`type` after sign-off while allowing `is_completed`/`sort_order`. | Full |
| `milestones` | None | `ALL` only when `public.owns_project(project_id)` is true. Lock trigger freezes `title`/`amount`/`due_date` after sign-off while allowing `status`/`sort_order`. | Full |
| `change_orders` | None | `ALL` only when `public.owns_project(project_id)` is true. Integrity trigger ensures inserts are pending agency quotes, validates `supersedes_id`, and blocks tampering with decided orders. | Full (client requests & atomic decision RPC) |
| `audit_events` | None | **`SELECT` only** when `public.owns_project(project_id)` is true. `INSERT`, `UPDATE`, `DELETE` are revoked so owners cannot forge or delete audit records. | Insert-only audit trail |
| `stripe_events` | None | None (`REVOKE ALL`). Strictly server-only. | Insert/delete idempotency guard |
| `contact_messages` | None | None (`REVOKE ALL`). Strictly server-only. | Insert public support inquiries |

---

## 4. `SECURITY DEFINER` Functions & RPCs

Every `SECURITY DEFINER` function pins `SET search_path = ''` and qualifies all table references with `public.`.

| Function | Executable By | Purpose & Security Properties |
| --- | --- | --- |
| `public.get_public_project(p_slug text)` | `anon`, `authenticated`, `service_role` | Read-only client portal loader. Returns curated JSON for a single non-draft project matching `p_slug`. Deliberately omits `user_id`, `client_email`, Stripe IDs, and `ip_hash`. Never returns `draft` projects. |
| `public.decide_change_order_atomic(p_project_id uuid, p_order_id uuid, p_decision change_order_status, p_signer_name text)` | **`service_role` only** (revoked from `public`, `anon`, `authenticated`) | Locks the parent project (`FOR SHARE`) and target change order (`FOR UPDATE`), verifies `project.status = 'approved'`, `order.project_id = p_project_id`, `order.status = 'pending'`, and `order.requested_by = 'agency'`, updates the change order decision, and when approved atomically inserts `"Change order: <title>"` into `public.milestones` in the same transaction. |
| `public.owns_project(p_project_id uuid)` | `authenticated`, `service_role` | Fast `STABLE` RLS ownership helper checking `EXISTS (SELECT 1 FROM public.projects WHERE id = p_project_id AND user_id = auth.uid())`, preventing recursive RLS lookups on child tables. |
| `public.handle_new_user()` | Trigger only (revoked from `public`, `anon`, `authenticated`) | `AFTER INSERT ON auth.users` trigger creating the matching `public.profiles` row on signup (`ON CONFLICT DO NOTHING`). |

---

## 5. Triggers

| Trigger | Table & Timing | Function | Behavior |
| --- | --- | --- | --- |
| `on_auth_user_created` | `auth.users` (`AFTER INSERT`) | `handle_new_user()` | Auto-creates `public.profiles` row for new auth users. |
| `*_set_updated_at` | `profiles`, `projects`, `scope_items`, `milestones`, `change_orders` (`BEFORE UPDATE`) | `set_updated_at()` | Keeps `updated_at` synchronized to `now()`. |
| `projects_guard_integrity` | `projects` (`BEFORE INSERT OR UPDATE`) | `guard_project_integrity()` | Blocks end-user JWTs from creating pre-approved projects, forging `locked_at`/`approved_at`/`approved_by_name`/`signed_document_hash`, or editing locked base terms (`title`, `summary`, `total_amount`, `currency`, `public_slug`). |
| `scope_items_guard_locked` | `scope_items` (`BEFORE INSERT OR UPDATE OR DELETE`) | `guard_locked_scope_items()` | Dedicated per-table trigger freezing `title`, `description`, and `type` after lock while permitting `is_completed` and `sort_order` updates (and cascading project deletes). |
| `milestones_guard_locked` | `milestones` (`BEFORE INSERT OR UPDATE OR DELETE`) | `guard_locked_milestones()` | Dedicated per-table trigger freezing `title`, `amount`, and `due_date` after lock while permitting `status` and `sort_order` updates (and cascading project deletes). |
| `change_orders_guard_integrity` | `change_orders` (`BEFORE INSERT OR UPDATE`) | `guard_change_order_integrity()` | Enforces that end-user inserts are `pending` `agency` proposals, validates `supersedes_id` points to a `rejected` order on the same project, and blocks modifying decided change orders or forging client approvals. |

---

## 6. Indexes (Including Every Foreign Key Column)

Automated coverage verified by [`tests/unit/schema-fk-indexes.test.ts`](../tests/unit/schema-fk-indexes.test.ts), which parses `database/schema.sql` and fails if any foreign key column lacks an index or primary key whose leading column is that column.

### Foreign Key Coverage Table

| Table | Foreign Key Column | References | Covering Index / Key (Leading Column) |
| --- | --- | --- | --- |
| `public.profiles` | `id` | `auth.users(id)` `ON DELETE CASCADE` | `profiles_pkey (id)` *(PRIMARY KEY)* |
| `public.projects` | `user_id` | `public.profiles(id)` `ON DELETE CASCADE` | `projects_user_id_created_at_idx (user_id, created_at desc)` |
| `public.scope_items` | `project_id` | `public.projects(id)` `ON DELETE CASCADE` | `scope_items_project_sort_idx (project_id, sort_order)` |
| `public.milestones` | `project_id` | `public.projects(id)` `ON DELETE CASCADE` | `milestones_project_sort_idx (project_id, sort_order)` |
| `public.change_orders` | `project_id` | `public.projects(id)` `ON DELETE CASCADE` | `change_orders_project_created_idx (project_id, created_at desc)` |
| `public.change_orders` | `supersedes_id` | `public.change_orders(id)` `ON DELETE SET NULL` | `change_orders_supersedes_idx (supersedes_id) WHERE supersedes_id IS NOT NULL` |
| `public.audit_events` | `project_id` | `public.projects(id)` `ON DELETE CASCADE` | `audit_events_project_created_idx (project_id, created_at desc)` |

### Additional Operational & Uniqueness Indexes

| Index / Constraint | Table | Columns & Purpose |
| --- | --- | --- |
| `profiles_stripe_customer_id_key` | `public.profiles` | `UNIQUE (stripe_customer_id)` — single-row lookup for Stripe webhook updates |
| `profiles_is_demo_created_at_idx` | `public.profiles` | `(created_at) WHERE is_demo = true` — fast cron lookup of expired demo sandboxes |
| `projects_public_slug_key` | `public.projects` | `UNIQUE (public_slug)` — O(log n) public portal slug lookup |
| `audit_events_viewed_dedup_idx` | `public.audit_events` | `(project_id, event_type, ip_hash, created_at desc) WHERE event_type = 'viewed'` — fast daily portal view deduplication |
| `stripe_events_pkey` | `public.stripe_events` | `PRIMARY KEY (id)` — insert-first webhook idempotency guard |
| `contact_messages_created_at_idx` | `public.contact_messages` | `(created_at desc)` — chronological support inbox queries |
