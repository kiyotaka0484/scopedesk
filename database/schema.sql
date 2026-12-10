-- =============================================================================
-- ScopeDesk — Database schema (Phase 1)
-- -----------------------------------------------------------------------------
-- Run this whole file once in the Supabase SQL editor (or `supabase db push`).
-- It is idempotent where practical (CREATE ... IF NOT EXISTS / OR REPLACE,
-- DROP POLICY IF EXISTS), so it is safe to re-run during development.
--
-- Security model
--   * Agency owners (role `authenticated`) can CRUD only rows they own.
--   * Anonymous clients never touch tables directly. They read a proposal via
--     the SECURITY DEFINER function `get_public_project(slug)`, which returns a
--     curated JSON payload for non-draft projects only.
--   * Client signatures (project approval, change-order decisions, change
--     requests) are written by Next.js Route Handlers using the service role
--     AFTER Zod validation and server-side state checks.
--   * Integrity triggers stop end users (anon/authenticated) from forging
--     approvals or editing a scope that has been signed and locked.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.project_status as enum ('draft', 'sent', 'approved', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.scope_item_type as enum ('deliverable', 'out_of_scope');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.milestone_status as enum ('pending', 'in_progress', 'paid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.change_order_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.change_order_source as enum ('agency', 'client');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_tier as enum ('free', 'pro');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Generic updated_at maintenance.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- True when the current request comes from an end user (browser JWT) rather
-- than the trusted server (service_role) or a database administrator.
create or replace function public.is_end_user_request()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.role(), '') in ('authenticated', 'anon');
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  full_name          text check (char_length(full_name) <= 120),
  agency_name        text check (char_length(agency_name) <= 120),
  brand_color        text not null default '#4f46e5'
                       check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  currency           text not null default 'USD'
                       check (currency ~ '^[A-Z]{3}$'),
  plan_tier           public.plan_tier not null default 'free',
  stripe_customer_id  text unique,
  subscription_status text check (subscription_status is null or subscription_status in ('active', 'trialing', 'past_due', 'canceled', 'unpaid')),
  current_period_end  timestamptz,
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

alter table public.profiles
  add column if not exists is_demo boolean not null default false,
  add column if not exists subscription_status text,
  add column if not exists current_period_end timestamptz;

do $$ begin
  alter table public.profiles
    add constraint profiles_subscription_status_check
      check (subscription_status is null or subscription_status in ('active', 'trialing', 'past_due', 'canceled', 'unpaid'));
exception when duplicate_object then null; end $$;

create index if not exists profiles_is_demo_created_at_idx
  on public.profiles (created_at)
  where is_demo = true;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile whenever a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, agency_name)
  values (
    new.id,
    nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 120), ''),
    nullif(left(trim(new.raw_user_meta_data ->> 'agency_name'), 120), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create table if not exists public.projects (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  public_slug      text not null unique
                     default replace(gen_random_uuid()::text, '-', '')
                     constraint projects_public_slug_check
                       check (public_slug ~ '^[a-z0-9][a-z0-9-]{7,119}$'),
  client_name      text not null check (char_length(client_name) between 1 and 160),
  client_email     text check (client_email is null or client_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  title            text not null check (char_length(title) between 1 and 200),
  summary          text check (char_length(summary) <= 5000),
  status           public.project_status not null default 'draft',
  total_amount     numeric(12, 2) not null default 0 check (total_amount >= 0),
  currency         text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  locked_at            timestamptz,
  approved_by_name     text check (char_length(approved_by_name) <= 160),
  approved_at          timestamptz,
  signed_document_hash text check (char_length(signed_document_hash) <= 128),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  -- An approved/completed project must carry a signature and a lock.
  constraint projects_approval_consistency check (
    (status in ('draft', 'sent') and locked_at is null and approved_at is null and approved_by_name is null)
    or
    (status in ('approved', 'completed') and locked_at is not null and approved_at is not null and approved_by_name is not null)
  )
);

alter table public.projects
  add column if not exists signed_document_hash text;

alter table public.projects
  drop constraint if exists projects_public_slug_check;
alter table public.projects
  add constraint projects_public_slug_check
    check (public_slug ~ '^[a-z0-9][a-z0-9-]{7,119}$');

create index if not exists projects_user_id_created_at_idx
  on public.projects (user_id, created_at desc);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- Scope-Creep Shield, part 1: protect approval fields and locked terms.
create or replace function public.guard_project_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_end_user_request() then
    return new; -- trusted server / admin
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'sent') then
      raise exception 'New projects must start as draft or sent'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.locked_at is distinct from old.locked_at
     or new.approved_at is distinct from old.approved_at
     or new.approved_by_name is distinct from old.approved_by_name
     or new.signed_document_hash is distinct from old.signed_document_hash then
    raise exception 'Approval fields can only be set by a client signature'
      using errcode = 'insufficient_privilege';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'approved' and old.status <> 'completed' then
      raise exception 'A project becomes approved only when the client signs'
        using errcode = 'insufficient_privilege';
    end if;
    if new.status = 'completed' and old.status <> 'approved' then
      raise exception 'Only approved projects can be marked completed'
        using errcode = 'check_violation';
    end if;
  end if;

  if old.locked_at is not null and (
       new.title        is distinct from old.title
    or new.summary      is distinct from old.summary
    or new.total_amount is distinct from old.total_amount
    or new.currency     is distinct from old.currency
    or new.public_slug  is distinct from old.public_slug
  ) then
    raise exception 'This proposal is signed and locked. Use a change order instead.'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end;
$$;

drop trigger if exists projects_guard_integrity on public.projects;
create trigger projects_guard_integrity
  before insert or update on public.projects
  for each row execute function public.guard_project_integrity();

-- ---------------------------------------------------------------------------
-- scope_items
-- ---------------------------------------------------------------------------
create table if not exists public.scope_items (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  description  text check (char_length(description) <= 2000),
  type         public.scope_item_type not null default 'deliverable',
  is_completed boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint scope_items_completion_only_deliverables
    check (type = 'deliverable' or is_completed = false)
);

create index if not exists scope_items_project_sort_idx
  on public.scope_items (project_id, sort_order);

drop trigger if exists scope_items_set_updated_at on public.scope_items;
create trigger scope_items_set_updated_at
  before update on public.scope_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- milestones
-- ---------------------------------------------------------------------------
create table if not exists public.milestones (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  amount      numeric(12, 2) not null default 0 check (amount >= 0),
  due_date    date,
  status      public.milestone_status not null default 'pending',
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists milestones_project_sort_idx
  on public.milestones (project_id, sort_order);

drop trigger if exists milestones_set_updated_at on public.milestones;
create trigger milestones_set_updated_at
  before update on public.milestones
  for each row execute function public.set_updated_at();

-- Scope-Creep Shield, part 2: once signed, scope & milestones are frozen.
-- Owners may still tick deliverables complete, reorder items, and advance
-- milestone payment status — but not rewrite what was agreed.
--
-- IMPORTANT: Dedicated per-table trigger functions prevent PostgreSQL PL/pgSQL
-- from binding `scope_items`-only columns (description, type) when firing on
-- `milestones` (which otherwise fails with SQLSTATE 42703: record "new" has no
-- field "description"). `guard_locked_scope()` is kept with nested IF branches
-- for backwards compatibility.
create or replace function public.guard_locked_scope_items()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_locked_at  timestamptz;
begin
  if not public.is_end_user_request() then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;

  v_project_id := coalesce(new.project_id, old.project_id);
  select p.locked_at into v_locked_at from public.projects p where p.id = v_project_id;

  if not found or v_locked_at is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE'
     and new.project_id  = old.project_id
     and new.title       is not distinct from old.title
     and new.description is not distinct from old.description
     and new.type        is not distinct from old.type then
    return new; -- is_completed / sort_order changes are fine
  end if;

  raise exception 'This proposal is signed and locked. Use a change order instead.'
    using errcode = 'insufficient_privilege';
end;
$$;

create or replace function public.guard_locked_milestones()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_locked_at  timestamptz;
begin
  if not public.is_end_user_request() then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;

  v_project_id := coalesce(new.project_id, old.project_id);
  select p.locked_at into v_locked_at from public.projects p where p.id = v_project_id;

  if not found or v_locked_at is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE'
     and new.project_id = old.project_id
     and new.title      is not distinct from old.title
     and new.amount     is not distinct from old.amount
     and new.due_date   is not distinct from old.due_date then
    return new; -- status / sort_order changes are fine
  end if;

  raise exception 'This proposal is signed and locked. Use a change order instead.'
    using errcode = 'insufficient_privilege';
end;
$$;

create or replace function public.guard_locked_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_locked_at  timestamptz;
begin
  if not public.is_end_user_request() then
    return coalesce(new, old);
  end if;

  -- Rows removed by an ON DELETE CASCADE from their parent project.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;

  v_project_id := coalesce(new.project_id, old.project_id);
  select p.locked_at into v_locked_at from public.projects p where p.id = v_project_id;

  -- Parent missing (e.g. cascading delete) or not locked: allow.
  if not found or v_locked_at is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' and new.project_id = old.project_id then
    if tg_table_name = 'scope_items' then
      if new.title       is not distinct from old.title
         and new.description is not distinct from old.description
         and new.type        is not distinct from old.type then
        return new; -- is_completed / sort_order changes are fine
      end if;
    elsif tg_table_name = 'milestones' then
      if new.title    is not distinct from old.title
         and new.amount   is not distinct from old.amount
         and new.due_date is not distinct from old.due_date then
        return new; -- status / sort_order changes are fine
      end if;
    end if;
  end if;

  raise exception 'This proposal is signed and locked. Use a change order instead.'
    using errcode = 'insufficient_privilege';
end;
$$;

drop trigger if exists scope_items_guard_locked on public.scope_items;
create trigger scope_items_guard_locked
  before insert or update or delete on public.scope_items
  for each row execute function public.guard_locked_scope_items();

drop trigger if exists milestones_guard_locked on public.milestones;
create trigger milestones_guard_locked
  before insert or update or delete on public.milestones
  for each row execute function public.guard_locked_milestones();

-- ---------------------------------------------------------------------------
-- change_orders
-- ---------------------------------------------------------------------------
create table if not exists public.change_orders (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects (id) on delete cascade,
  supersedes_id     uuid references public.change_orders (id) on delete set null,
  title             text not null check (char_length(title) between 1 and 200),
  description       text check (char_length(description) <= 4000),
  added_amount      numeric(12, 2) not null default 0 check (added_amount >= 0),
  added_days        integer not null default 0 check (added_days between 0 and 3650),
  status            public.change_order_status not null default 'pending',
  requested_by      public.change_order_source not null default 'agency',
  requester_name    text check (char_length(requester_name) <= 160),
  approved_by_name  text check (char_length(approved_by_name) <= 160),
  approved_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint change_orders_decision_consistency check (
    (status = 'pending' and approved_at is null and approved_by_name is null)
    or
    (status in ('approved', 'rejected') and approved_at is not null and approved_by_name is not null)
  ),
  constraint change_orders_no_self_supersede check (
    supersedes_id is null or supersedes_id <> id
  )
);

alter table public.change_orders
  add column if not exists supersedes_id uuid references public.change_orders (id) on delete set null;

alter table public.change_orders
  drop constraint if exists change_orders_no_self_supersede;
alter table public.change_orders
  add constraint change_orders_no_self_supersede
    check (supersedes_id is null or supersedes_id <> id);

create index if not exists change_orders_project_created_idx
  on public.change_orders (project_id, created_at desc);

create index if not exists change_orders_supersedes_idx
  on public.change_orders (supersedes_id)
  where supersedes_id is not null;

drop trigger if exists change_orders_set_updated_at on public.change_orders;
create trigger change_orders_set_updated_at
  before update on public.change_orders
  for each row execute function public.set_updated_at();

-- Only the client can approve or reject a change order (via the server).
create or replace function public.guard_change_order_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_end_user_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.requested_by <> 'agency' then
      raise exception 'Change orders must be created as pending agency proposals'
        using errcode = 'check_violation';
    end if;
    if new.supersedes_id is not null then
      if not exists (
        select 1
        from public.change_orders prev
        where prev.id = new.supersedes_id
          and prev.project_id = new.project_id
          and prev.status = 'rejected'
      ) then
        raise exception 'A revised change order must supersede a declined change order on the same project'
          using errcode = 'check_violation';
      end if;
    end if;
    return new;
  end if;

  if old.status <> 'pending' then
    raise exception 'A decided change order cannot be modified'
      using errcode = 'insufficient_privilege';
  end if;

  if new.status is distinct from old.status
     or new.approved_at is distinct from old.approved_at
     or new.approved_by_name is distinct from old.approved_by_name
     or (new.requested_by is distinct from old.requested_by
         -- an agency may convert a client request into a priced proposal
         and not (old.requested_by = 'client' and new.requested_by = 'agency'))
     or new.requester_name is distinct from old.requester_name
     or new.project_id is distinct from old.project_id
     or new.supersedes_id is distinct from old.supersedes_id then
    raise exception 'Only the client can decide on a change order'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end;
$$;

drop trigger if exists change_orders_guard_integrity on public.change_orders;
create trigger change_orders_guard_integrity
  before insert or update on public.change_orders
  for each row execute function public.guard_change_order_integrity();

-- ---------------------------------------------------------------------------
-- audit_events (service-role writes only; owners may SELECT their projects)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_events (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  event_type    text not null check (
                  event_type in (
                    'sent',
                    'viewed',
                    'approved',
                    'completed',
                    'project_reopened',
                    'milestone_paid',
                    'milestone_status_changed',
                    'change_requested',
                    'change_quoted',
                    'change_approved',
                    'change_rejected'
                  )
                ),
  actor_name    text check (char_length(actor_name) <= 160),
  ip_hash       text check (char_length(ip_hash) <= 128),
  user_agent    text check (char_length(user_agent) <= 512),
  document_hash text check (char_length(document_hash) <= 128),
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

alter table public.audit_events
  drop constraint if exists audit_events_event_type_check;
alter table public.audit_events
  add constraint audit_events_event_type_check
    check (
      event_type in (
        'sent',
        'viewed',
        'approved',
        'completed',
        'project_reopened',
        'milestone_paid',
        'milestone_status_changed',
        'change_requested',
        'change_quoted',
        'change_approved',
        'change_rejected'
      )
    );

create index if not exists audit_events_project_created_idx
  on public.audit_events (project_id, created_at desc);

create index if not exists audit_events_viewed_dedup_idx
  on public.audit_events (project_id, event_type, ip_hash, created_at desc)
  where event_type = 'viewed';

-- ---------------------------------------------------------------------------
-- stripe_events (webhook idempotency log; service-role only)
-- ---------------------------------------------------------------------------
create table if not exists public.stripe_events (
  id           text primary key,
  event_type   text not null,
  processed_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.projects      enable row level security;
alter table public.scope_items   enable row level security;
alter table public.milestones    enable row level security;
alter table public.change_orders enable row level security;
alter table public.audit_events  enable row level security;
alter table public.stripe_events enable row level security;

-- Ownership helper (SECURITY DEFINER avoids recursive RLS evaluation and keeps
-- child-table policies fast and readable).
create or replace function public.owns_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id
      and p.user_id = (select auth.uid())
  );
$$;

revoke all on function public.owns_project(uuid) from public;
grant execute on function public.owns_project(uuid) to authenticated, service_role;

-- profiles: read/update own row only. Rows are created by the auth trigger.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column-level privileges: users may NOT self-upgrade plan_tier, set billing ids,
-- or toggle is_demo.
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, agency_name, brand_color, currency) on public.profiles to authenticated;

-- projects: full CRUD on own rows.
drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own" on public.projects
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own" on public.projects
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own" on public.projects
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own" on public.projects
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Child tables: full CRUD when the parent project is owned by the caller.
drop policy if exists "scope_items_owner_all" on public.scope_items;
create policy "scope_items_owner_all" on public.scope_items
  for all to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

drop policy if exists "milestones_owner_all" on public.milestones;
create policy "milestones_owner_all" on public.milestones
  for all to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

drop policy if exists "change_orders_owner_all" on public.change_orders;
create policy "change_orders_owner_all" on public.change_orders
  for all to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

-- Anonymous users get no direct table access at all.
revoke all on public.projects, public.scope_items, public.milestones, public.change_orders from anon;
grant select, insert, update, delete
  on public.projects, public.scope_items, public.milestones, public.change_orders
  to authenticated;

-- audit_events: project owners can read; only service_role may write.
drop policy if exists "audit_events_select_own" on public.audit_events;
create policy "audit_events_select_own" on public.audit_events
  for select to authenticated
  using (public.owns_project(project_id));

revoke all on public.audit_events from anon, authenticated;
grant select on public.audit_events to authenticated;

-- stripe_events: strictly server-only (service_role bypasses RLS).
revoke all on public.stripe_events from anon, authenticated;

-- Ensure schema usage and full service_role access even when a Supabase project
-- restricts default privileges on public tables.
grant usage on schema public to anon, authenticated, service_role;
grant all privileges
  on public.profiles,
     public.projects,
     public.scope_items,
     public.milestones,
     public.change_orders,
     public.audit_events,
     public.stripe_events
  to service_role;

-- ---------------------------------------------------------------------------
-- Public portal read RPC
-- ---------------------------------------------------------------------------
-- Returns a curated, client-safe JSON document for a proposal identified by its
-- unguessable public slug. Drafts are never exposed. Internal identifiers such
-- as user_id and billing data are deliberately omitted.
create or replace function public.get_public_project(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'project', jsonb_build_object(
      'id',               p.id,
      'public_slug',      p.public_slug,
      'client_name',      p.client_name,
      'title',            p.title,
      'summary',          p.summary,
      'status',           p.status,
      'total_amount',     p.total_amount,
      'currency',         p.currency,
      'locked_at',            p.locked_at,
      'approved_by_name',     p.approved_by_name,
      'approved_at',          p.approved_at,
      'signed_document_hash', p.signed_document_hash,
      'created_at',           p.created_at
    ),
    'agency', jsonb_build_object(
      'agency_name', pr.agency_name,
      'full_name',   pr.full_name,
      'brand_color', pr.brand_color
    ),
    'scope_items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'title', s.title, 'description', s.description,
        'type', s.type, 'is_completed', s.is_completed, 'sort_order', s.sort_order
      ) order by s.sort_order, s.created_at)
      from public.scope_items s where s.project_id = p.id
    ), '[]'::jsonb),
    'milestones', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'title', m.title, 'amount', m.amount,
        'due_date', m.due_date, 'status', m.status, 'sort_order', m.sort_order
      ) order by m.sort_order, m.due_date nulls last)
      from public.milestones m where m.project_id = p.id
    ), '[]'::jsonb),
    'change_orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'supersedes_id', c.supersedes_id, 'title', c.title, 'description', c.description,
        'added_amount', c.added_amount, 'added_days', c.added_days,
        'status', c.status, 'requested_by', c.requested_by,
        'requester_name', c.requester_name,
        'approved_by_name', c.approved_by_name, 'approved_at', c.approved_at,
        'created_at', c.created_at
      ) order by c.created_at desc)
      from public.change_orders c where c.project_id = p.id
    ), '[]'::jsonb),
    'signature_events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ae.id,
        'event_type', ae.event_type,
        'actor_name', ae.actor_name,
        'document_hash', ae.document_hash,
        'created_at', ae.created_at
      ) order by ae.created_at asc)
      from public.audit_events ae
      where ae.project_id = p.id
        and ae.event_type in ('approved', 'change_approved', 'change_rejected')
    ), '[]'::jsonb)
  )
  from public.projects p
  join public.profiles pr on pr.id = p.user_id
  where p.public_slug = p_slug
    and p.status <> 'draft'
  limit 1;
$$;

revoke all on function public.get_public_project(text) from public;
grant execute on function public.get_public_project(text) to anon, authenticated, service_role;

-- Internal helpers are not callable through the API.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_end_user_request() from public;
grant execute on function public.is_end_user_request() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Atomic change-order decision RPC (service_role only)
-- ---------------------------------------------------------------------------
-- Decides a pending agency change order in a single transaction. When approved,
-- appends a matching pending milestone ("Change order: <title>") at the end of
-- the payment schedule so sum(milestones) always matches the revised contract
-- total.
create or replace function public.decide_change_order_atomic(
  p_project_id  uuid,
  p_order_id    uuid,
  p_decision    public.change_order_status,
  p_signer_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project         public.projects%rowtype;
  v_order           public.change_orders%rowtype;
  v_updated_order   public.change_orders%rowtype;
  v_created_ms      public.milestones%rowtype;
  v_next_sort_order integer;
  v_now             timestamptz := now();
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected'
      using errcode = 'check_violation';
  end if;

  select * into v_project
  from public.projects
  where id = p_project_id
  for share;

  if not found or v_project.status <> 'approved' then
    return jsonb_build_object(
      'ok', false,
      'status', 409,
      'error', 'Change orders can only be decided on active, signed projects.'
    );
  end if;

  select * into v_order
  from public.change_orders
  where id = p_order_id
    and project_id = p_project_id
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'status', 404,
      'error', 'Change order not found.'
    );
  end if;

  if v_order.status <> 'pending' or v_order.requested_by <> 'agency' then
    return jsonb_build_object(
      'ok', false,
      'status', 409,
      'error', 'This change order is no longer awaiting a client decision.'
    );
  end if;

  update public.change_orders
  set status = p_decision,
      approved_by_name = p_signer_name,
      approved_at = v_now
  where id = v_order.id
  returning * into v_updated_order;

  if p_decision = 'approved' then
    select coalesce(max(m.sort_order), -1) + 1
    into v_next_sort_order
    from public.milestones m
    where m.project_id = p_project_id;

    insert into public.milestones (
      project_id,
      title,
      amount,
      due_date,
      status,
      sort_order
    )
    values (
      p_project_id,
      left('Change order: ' || v_updated_order.title, 200),
      v_updated_order.added_amount,
      null,
      'pending',
      v_next_sort_order
    )
    returning * into v_created_ms;
  end if;

  return jsonb_build_object(
    'ok', true,
    'change_order', jsonb_build_object(
      'id', v_updated_order.id,
      'supersedes_id', v_updated_order.supersedes_id,
      'title', v_updated_order.title,
      'description', v_updated_order.description,
      'added_amount', v_updated_order.added_amount,
      'added_days', v_updated_order.added_days,
      'status', v_updated_order.status,
      'requested_by', v_updated_order.requested_by,
      'requester_name', v_updated_order.requester_name,
      'approved_by_name', v_updated_order.approved_by_name,
      'approved_at', v_updated_order.approved_at,
      'created_at', v_updated_order.created_at
    ),
    'milestone', case when p_decision = 'approved' then jsonb_build_object(
      'id', v_created_ms.id,
      'title', v_created_ms.title,
      'amount', v_created_ms.amount,
      'due_date', v_created_ms.due_date,
      'status', v_created_ms.status,
      'sort_order', v_created_ms.sort_order
    ) else null end
  );
end;
$$;

revoke all on function public.decide_change_order_atomic(uuid, uuid, public.change_order_status, text) from public, anon, authenticated;
grant execute on function public.decide_change_order_atomic(uuid, uuid, public.change_order_status, text) to service_role;

-- ---------------------------------------------------------------------------
-- contact_messages (public /contact form submissions — service_role only)
-- ---------------------------------------------------------------------------
create table if not exists public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  email      text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject    text not null check (char_length(subject) between 1 and 200),
  message    text not null check (char_length(message) between 10 and 5000),
  ip_hash    text check (char_length(ip_hash) <= 128),
  user_agent text check (char_length(user_agent) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

revoke all on public.contact_messages from anon, authenticated;
grant select, insert, update, delete on public.contact_messages to service_role;
