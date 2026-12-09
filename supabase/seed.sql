-- =============================================================================
-- ScopeDesk — Optional Sample Seed Data
-- -----------------------------------------------------------------------------
-- Safe & idempotent:
--   * Looks up the first existing profile in `public.profiles`.
--   * If no user has signed up yet, exits cleanly with a NOTICE (no error).
--   * If that workspace already has projects, skips inserting duplicates.
--
-- Note: The one-click Demo Sandbox ("Enter Demo Workspace" on /login) seeds
-- fresh isolated workspaces automatically via `lib/demo/seed.ts`. Use this
-- script only if you want sample proposals pre-loaded for a manually created
-- local user via `supabase db reset` or the SQL Editor.
-- =============================================================================

do $$
declare
  v_user_id uuid;
  v_existing_count integer;
  v_proj_approved uuid;
  v_proj_sent uuid;
  v_due_1 date := current_date - 14;
  v_due_2 date := current_date + 7;
  v_due_3 date := current_date + 21;
  v_canonical_approved text;
  v_approved_hash text;
begin
  select id into v_user_id
  from public.profiles
  order by created_at asc
  limit 1;

  if v_user_id is null then
    raise notice 'ScopeDesk seed skipped: no rows in public.profiles yet. Sign up first or use the One-Click Demo on /login.';
    return;
  end if;

  select count(*) into v_existing_count
  from public.projects
  where user_id = v_user_id;

  if v_existing_count > 0 then
    raise notice 'ScopeDesk seed skipped: workspace % already has % project(s).', v_user_id, v_existing_count;
    return;
  end if;

  -- Compute canonical SHA-256 scope hash matching lib/audit-helpers.ts (built-in pg sha256)
  v_canonical_approved := format(
    '{"version":1,"title":"Brand Identity Refresh","summary":"Visual identity refresh ahead of Northwind''s third cafe opening — logo suite, color/type system, and brand guidelines.","currency":"USD","totalAmount":"12500.00","deliverables":[{"title":"Brand discovery workshop","description":"Half-day stakeholder positioning session."},{"title":"Logo suite","description":"Primary, secondary, and icon marks in SVG/PNG."},{"title":"Brand guidelines (40 pages)","description":"Usage rules, spacing, and typography specs."}],"outOfScope":[{"title":"Packaging and label design","description":"Quoted separately via change order."},{"title":"Website design or development","description":""}],"milestones":[{"title":"Kickoff deposit (40%%)","amount":"5000.00","dueDate":"%s"},{"title":"Identity delivery (30%%)","amount":"3750.00","dueDate":"%s"},{"title":"Guidelines hand-off (30%%)","amount":"3750.00","dueDate":"%s"}]}',
    to_char(v_due_1, 'YYYY-MM-DD'),
    to_char(v_due_2, 'YYYY-MM-DD'),
    to_char(v_due_3, 'YYYY-MM-DD')
  );
  v_approved_hash := encode(sha256(convert_to(v_canonical_approved, 'UTF8')), 'hex');

  -- 1. Signed & locked project with a pending agency change order
  insert into public.projects (
    user_id,
    public_slug,
    client_name,
    client_email,
    title,
    summary,
    status,
    total_amount,
    currency,
    approved_by_name,
    approved_at,
    locked_at,
    signed_document_hash
  ) values (
    v_user_id,
    'sample-brand-refresh-seed0001',
    'Northwind Coffee Co.',
    'maya.chen@northwind.example',
    'Brand Identity Refresh',
    'Visual identity refresh ahead of Northwind''s third cafe opening — logo suite, color/type system, and brand guidelines.',
    'approved',
    12500.00,
    'USD',
    'Maya Chen',
    now() - interval '9 days',
    now() - interval '9 days',
    v_approved_hash
  )
  on conflict (public_slug) do nothing
  returning id into v_proj_approved;

  if v_proj_approved is not null then
    insert into public.scope_items (project_id, title, description, type, is_completed, sort_order) values
      (v_proj_approved, 'Brand discovery workshop', 'Half-day stakeholder positioning session.', 'deliverable', true, 0),
      (v_proj_approved, 'Logo suite', 'Primary, secondary, and icon marks in SVG/PNG.', 'deliverable', true, 1),
      (v_proj_approved, 'Brand guidelines (40 pages)', 'Usage rules, spacing, and typography specs.', 'deliverable', false, 2),
      (v_proj_approved, 'Packaging and label design', 'Quoted separately via change order.', 'out_of_scope', false, 3),
      (v_proj_approved, 'Website design or development', null, 'out_of_scope', false, 4);

    insert into public.milestones (project_id, title, amount, due_date, status, sort_order) values
      (v_proj_approved, 'Kickoff deposit (40%)', 5000.00, v_due_1, 'paid', 0),
      (v_proj_approved, 'Identity delivery (30%)', 3750.00, v_due_2, 'in_progress', 1),
      (v_proj_approved, 'Guidelines hand-off (30%)', 3750.00, v_due_3, 'pending', 2);

    insert into public.change_orders (
      project_id, title, description, added_amount, added_days, status, requested_by
    ) values (
      v_proj_approved,
      'Seasonal packaging label set',
      'Design 4 seasonal label variants for retail coffee bags, including print-ready dielines.',
      1850.00,
      6,
      'pending',
      'agency'
    );

    insert into public.audit_events (project_id, event_type, actor_name, user_agent, document_hash, metadata, created_at) values
      (v_proj_approved, 'sent', 'Northstar Studio', 'ScopeDesk Seed', null, '{"client_name":"Northwind Coffee Co.","total_amount":12500,"currency":"USD"}'::jsonb, now() - interval '15 days'),
      (v_proj_approved, 'viewed', 'Maya Chen', 'ScopeDesk Seed', null, jsonb_build_object('day', to_char(now() - interval '9 days', 'YYYY-MM-DD')), now() - interval '9 days' - interval '3 hours'),
      (v_proj_approved, 'approved', 'Maya Chen', 'ScopeDesk Seed', v_approved_hash, '{"total_amount":12500,"currency":"USD"}'::jsonb, now() - interval '9 days');
  end if;

  -- 2. Proposal awaiting client signature in /p/[slug]
  insert into public.projects (
    user_id,
    public_slug,
    client_name,
    client_email,
    title,
    summary,
    status,
    total_amount,
    currency
  ) values (
    v_user_id,
    'sample-website-redesign-seed0002',
    'Lumen Health Clinic',
    'ops@lumenhealth.example',
    'Marketing Website Redesign',
    'Rebuild lumenhealth.com to increase online appointment bookings with accessible service pages and an editable CMS.',
    'sent',
    18400.00,
    'USD'
  )
  on conflict (public_slug) do nothing
  returning id into v_proj_sent;

  if v_proj_sent is not null then
    insert into public.scope_items (project_id, title, description, type, is_completed, sort_order) values
      (v_proj_sent, 'UX audit & sitemap', 'Analytics review and information architecture.', 'deliverable', false, 0),
      (v_proj_sent, 'High-fidelity UI design', 'Responsive Figma component library.', 'deliverable', false, 1),
      (v_proj_sent, 'Next.js & headless CMS build', 'WCAG 2.2 AA build with editable content blocks.', 'deliverable', false, 2),
      (v_proj_sent, 'Patient portal or EHR integration', null, 'out_of_scope', false, 3),
      (v_proj_sent, 'Paid ads management', null, 'out_of_scope', false, 4);

    insert into public.milestones (project_id, title, amount, due_date, status, sort_order) values
      (v_proj_sent, 'Project deposit (30%)', 5520.00, (current_date + 5), 'pending', 0),
      (v_proj_sent, 'Design sign-off (40%)', 7360.00, (current_date + 30), 'pending', 1),
      (v_proj_sent, 'Launch (30%)', 5520.00, (current_date + 60), 'pending', 2);

    insert into public.audit_events (project_id, event_type, actor_name, user_agent, document_hash, metadata, created_at) values
      (v_proj_sent, 'sent', 'Northstar Studio', 'ScopeDesk Seed', null, '{"client_name":"Lumen Health Clinic","total_amount":18400,"currency":"USD"}'::jsonb, now() - interval '3 days'),
      (v_proj_sent, 'viewed', 'Lumen Health Clinic', 'ScopeDesk Seed', null, jsonb_build_object('day', to_char(now() - interval '2 days', 'YYYY-MM-DD')), now() - interval '2 days');
  end if;
end $$;
