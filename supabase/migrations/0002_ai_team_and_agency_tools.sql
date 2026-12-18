-- AI team (specialist agents), agency access after handover, who pays after a transfer,
-- and free AI previews built from any web address.

-- ---- AI team ----
-- Which agents a customer wants to see. Empty array = show all of them.
alter table public.profiles add column agents_enabled text[] not null default '{}';
-- Customer's own names for each specialist agent, e.g. {"ads": "Max"}. The All-in-one agent uses agent_name.
alter table public.profiles add column agent_names jsonb not null default '{}';
grant update (agents_enabled) on public.profiles to authenticated;

-- One conversation with one agent. Messages are stored as [{role, content, at}].
create table public.agent_threads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  agent text not null,          -- team | ads | scripts | marketing | seo
  site_id uuid references public.sites on delete set null,
  title text not null default '',
  messages jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.agent_threads (owner_id, updated_at desc);
alter table public.agent_threads enable row level security;
create policy "own agent threads" on public.agent_threads for select using (auth.uid() = owner_id);

-- ---- Access after handover ----
-- People besides the owner who can work on a site (usually the agency that built it).
-- The owner can remove them at any time.
create table public.site_collaborators (
  site_id uuid not null references public.sites on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  added_by uuid references public.profiles on delete set null,
  last_checkin_at timestamptz,   -- agency's monthly check-in with the client
  checkin_note text not null default '',
  checkin_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (site_id, user_id)
);
create index on public.site_collaborators (user_id);
alter table public.site_collaborators enable row level security;

-- Security definer so the sites <-> collaborators policies don't loop into each other.
create function public.owns_site(sid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.sites where id = sid and owner_id = auth.uid());
$$;

create policy "see collaborators" on public.site_collaborators for select using (
  auth.uid() = user_id or public.owns_site(site_id)
);

-- Collaborators can see the sites and versions they help with.
create policy "collaborator sites" on public.sites for select using (
  exists (select 1 from public.site_collaborators c where c.site_id = id and c.user_id = auth.uid())
);
create policy "collaborator site versions" on public.site_versions for select using (
  exists (select 1 from public.site_collaborators c where c.site_id = site_versions.site_id and c.user_id = auth.uid())
);

-- ---- Who pays after a transfer ----
-- null = the owner pays (normal). Otherwise the person whose plan covers this site.
alter table public.sites add column billed_to uuid references public.profiles on delete set null;
create index on public.sites (billed_to);

alter table public.site_transfers
  add column keep_access boolean not null default false,  -- sender keeps working access after handover
  add column billing text not null default 'client' check (billing in ('client', 'sender'));

-- ---- Free AI previews ----
create table public.previews (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(gen_random_bytes(16), 'hex'),
  source_url text not null,
  business_name text not null default '',
  summary text not null default '',     -- what was read from the old site, used if they claim it
  html text,
  status text not null default 'building', -- building | ready | error
  created_by uuid references public.profiles on delete set null,
  claimed_site_id uuid references public.sites on delete set null,
  ip text,
  created_at timestamptz not null default now()
);
create index on public.previews (ip, created_at desc);
create index on public.previews (created_by, created_at desc);
alter table public.previews enable row level security;
create policy "own previews" on public.previews for select using (auth.uid() = created_by);

-- Monthly AI team usage (reset when the month changes). Written by the server only.
alter table public.profiles
  add column agent_tasks_month text,
  add column agent_tasks_used integer not null default 0;
