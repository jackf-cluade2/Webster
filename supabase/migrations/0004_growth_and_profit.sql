-- Growth tools and protecting Webster Unlimited's profit:
-- AI cost per request, a fair-use guard, extra site slots, visits, leads, monthly reports,
-- brand kits and preview tracking.

-- ---- AI cost per request (admin only; no customer policies) ----
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles on delete set null,
  site_id uuid references public.sites on delete set null,
  kind text not null,            -- build | edit | refresh | agent | preview | report | tip
  provider text not null,        -- anthropic | openai
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  created_at timestamptz not null default now()
);
create index ai_usage_user_month on public.ai_usage (user_id, created_at);
alter table public.ai_usage enable row level security;

-- ---- Plan add-ons ----
alter table public.profiles
  add column company_name text not null default '',        -- agency name for white-label reports and previews
  add column fair_use_slowed_at timestamptz,                -- last time bursts of agent requests were slowed down (staff only)
  add column extra_sites integer not null default 0,        -- paid extra site slots on Webster Unlimited
  add column extra_sites_subscription_id text,
  add column weekly_tip text,
  add column weekly_tip_at timestamptz;
grant update (company_name) on public.profiles to authenticated;

-- ---- Brand kit (per site, so agencies keep one per client) ----
alter table public.sites add column brand_kit jsonb not null default '{}';
-- A short list of what each version changed, written by the agent.
alter table public.site_versions add column note text not null default '';

-- ---- Visits, counted per day and page by a tiny beacon on each published site ----
create table public.site_visits (
  site_id uuid not null references public.sites on delete cascade,
  day date not null,
  path text not null default '/',
  count integer not null default 0,
  primary key (site_id, day, path)
);
alter table public.site_visits enable row level security;
create policy "site people read visits" on public.site_visits for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = site_visits.site_id and c.user_id = auth.uid())
);

create function public.track_visit(p_site uuid, p_path text) returns void
language sql security definer set search_path = public as $$
  insert into public.site_visits (site_id, day, path, count)
  values (p_site, current_date, left(coalesce(nullif(p_path, ''), '/'), 120), 1)
  on conflict (site_id, day, path) do update set count = public.site_visits.count + 1;
$$;
revoke execute on function public.track_visit(uuid, text) from public, anon, authenticated;

-- ---- Leads inbox: form submissions from published sites ----
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  kind text not null default 'contact' check (kind in ('contact', 'booking', 'order')),
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  message text not null default '',
  fields jsonb not null default '{}',
  status text not null default 'new' check (status in ('new', 'replied', 'done')),
  auto_replied_at timestamptz,
  review_requested_at timestamptz,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index leads_site_created on public.leads (site_id, created_at desc);
alter table public.leads enable row level security;
create policy "site people read leads" on public.leads for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = leads.site_id and c.user_id = auth.uid())
);

-- ---- Monthly results report, one per site per month ----
create table public.site_reports (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  month text not null,             -- YYYY-MM the report covers
  visits integer not null default 0,
  visits_before integer not null default 0,
  leads integer not null default 0,
  bookings integer not null default 0,
  orders integer not null default 0,
  top_page text not null default '/',
  changes text[] not null default '{}',
  suggestion text not null default '',
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (site_id, month)
);
alter table public.site_reports enable row level security;
create policy "site people read reports" on public.site_reports for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = site_reports.site_id and c.user_id = auth.uid())
);

-- ---- Previews that win customers ----
alter table public.previews
  add column open_count integer not null default 0,
  add column first_opened_at timestamptz,
  add column last_opened_at timestamptz,
  add column source_html text;     -- the business's current page, shown as "Before" (rendered with scripts off)

-- ---- Add-on purchases (extra sites). Keyed by Stripe Checkout session, so a retried webhook never adds twice. ----
create table public.addon_purchases (
  session_id text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('extra_sites')),
  quantity integer not null default 1,
  created_at timestamptz not null default now()
);
alter table public.addon_purchases enable row level security;
create policy "own addon purchases" on public.addon_purchases for select using (user_id = auth.uid());

-- One row per AI agent request, so bursts can be slowed down (fair use). Staff only.
create table public.agent_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index agent_requests_user_time on public.agent_requests (user_id, created_at);
alter table public.agent_requests enable row level security;

-- The owner's wishes for the next monthly refresh, approved from the results report. Used once, then cleared.
alter table public.sites add column refresh_notes text not null default '', add column refresh_approved_at timestamptz;
-- The agency roll-up email goes out once a month.
alter table public.profiles add column rollup_sent_month text;
