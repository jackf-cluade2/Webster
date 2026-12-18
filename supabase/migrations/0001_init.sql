-- Webster initial schema. Run in the Supabase SQL editor or with `supabase db push`.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  agent_name text not null default 'Webster',
  plan text check (plan in ('standard', 'advanced', 'professional', 'unlimited', 'agency')),
  plan_status text not null default 'none', -- none | trialing | active | past_due | canceled | expired
  plan_expires_at timestamptz,               -- end of paid period for one-time plans
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  trial_ends_at timestamptz,
  current_period_end timestamptz,            -- next monthly charge for Standard
  cancel_at_period_end boolean not null default false,
  trial_reminder_sent_at timestamptz,
  expiry_reminder_sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- Proof of what each customer agreed to and when (keep at least 3 years).
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null, -- terms | auto_renewal | start_now
  plan text,
  wording text not null,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  plan text,
  reason text not null default '',
  status text not null default 'open', -- open | approved | declined
  created_at timestamptz not null default now()
);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  name text not null,
  slug text not null unique, -- public address: <slug>.<SITES_ROOT_DOMAIN> or /s/<slug>
  industry text not null default '',
  description text not null default '',
  goals text not null default '',
  style text not null default '',
  html text,
  pending_html text,          -- monthly refresh waiting for the owner's approval
  pending_created_at timestamptz,
  status text not null default 'draft', -- draft | building | live | error
  custom_domain text unique,
  last_refreshed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every generated or refreshed version is kept so owners can roll back.
create table public.site_versions (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  html text not null,
  reason text not null default 'build', -- build | refresh | edit
  created_at timestamptz not null default now()
);

-- Ownership handoff: an owner transfers a site to a client for free.
create table public.site_transfers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  from_owner uuid not null references public.profiles on delete cascade,
  to_email text not null,
  site_name text not null default '',   -- kept for history even if the site is renamed or deleted
  message text not null default '',     -- optional personal note to the client
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  status text not null default 'pending', -- pending | accepted | declined | canceled
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  reminder_sent_at timestamptz,
  last_sent_at timestamptz not null default now(),
  accepted_at timestamptz,
  to_owner uuid references public.profiles on delete set null
);

create index on public.sites (owner_id);
create index on public.site_versions (site_id, created_at desc);
create index on public.site_transfers (lower(to_email), status);

-- Create a profile whenever someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  if new.raw_user_meta_data ? 'terms_accepted_at' then
    insert into public.consents (user_id, kind, wording, created_at)
    values (new.id, 'terms',
            'Agreed to the Terms of Service and Privacy Policy, version ' || coalesce(new.raw_user_meta_data->>'terms_version', 'unknown'),
            (new.raw_user_meta_data->>'terms_accepted_at')::timestamptz);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row level security: owners see only their own data.
alter table public.profiles enable row level security;
alter table public.sites enable row level security;
alter table public.site_versions enable row level security;
alter table public.site_transfers enable row level security;
alter table public.consents enable row level security;
alter table public.refund_requests enable row level security;

create policy "own profile" on public.profiles
  for select using (auth.uid() = id);

-- Owners may only change their agent name; billing columns are written by the server.
create policy "rename own agent" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
revoke update on public.profiles from authenticated;
grant update (agent_name) on public.profiles to authenticated;

create policy "own sites" on public.sites
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "own site versions" on public.site_versions
  for select using (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()));

create policy "own transfers" on public.site_transfers
  for select using (
    auth.uid() = from_owner
    or auth.uid() = to_owner
    or lower(to_email) = lower(auth.jwt() ->> 'email')
  );

create policy "own consents" on public.consents
  for select using (auth.uid() = user_id);

create policy "own refund requests" on public.refund_requests
  for select using (auth.uid() = user_id);
