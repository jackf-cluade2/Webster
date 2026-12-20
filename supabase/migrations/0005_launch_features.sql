-- Launch features: multi-page sites, owners' own photos, online store, bookings and quarterly redesigns.

-- ---- Multi-page sites ----
-- Every page lives in sites.html as one bundle: the home page first, then each extra page after a
-- <!-- webster:page /about --> marker (see src/lib/pages.ts). Versions, refreshes and handovers keep working unchanged.
-- `pages` is the list of extra pages the owner asked for, e.g. {about,services,contact}.
alter table public.sites
  add column pages text[] not null default '{}',
  add column pending_kind text not null default 'refresh' check (pending_kind in ('refresh', 'redesign')),
  add column last_redesigned_at timestamptz,
  add column booking_settings jsonb not null default '{}',
  add column store_enabled boolean not null default false,
  add column bookings_enabled boolean not null default false;

-- ---- Owners' own photos and logos ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'])
on conflict (id) do nothing;

create table public.site_media (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  path text not null unique,          -- path inside the site-media bucket
  url text not null,                  -- public URL the agent puts in the site
  label text not null default '',     -- what the photo shows, so the agent puts it in the right place
  kind text not null default 'photo' check (kind in ('photo', 'logo')),
  created_at timestamptz not null default now()
);
create index site_media_site on public.site_media (site_id, created_at);
alter table public.site_media enable row level security;
create policy "site people read media" on public.site_media for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = site_media.site_id and c.user_id = auth.uid())
);

-- ---- Online store: payments go straight to the site owner's own Stripe account (Stripe Connect) ----
alter table public.profiles
  add column stripe_connect_id text unique,
  add column stripe_connect_ready boolean not null default false;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  name text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 50 and price_cents <= 100000000),
  currency text not null default 'usd',
  image_url text,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index products_site on public.products (site_id, sort, created_at);
alter table public.products enable row level security;
create policy "site people read products" on public.products for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = products.site_id and c.user_id = auth.uid())
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  product_id uuid references public.products on delete set null,
  product_name text not null,
  quantity integer not null default 1,
  amount_cents integer not null,
  currency text not null default 'usd',
  customer_name text not null default '',
  customer_email text not null default '',
  stripe_session_id text not null unique,
  status text not null default 'paid' check (status in ('paid', 'fulfilled', 'refunded')),
  created_at timestamptz not null default now()
);
create index orders_site on public.orders (site_id, created_at desc);
alter table public.orders enable row level security;
create policy "site people read orders" on public.orders for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = orders.site_id and c.user_id = auth.uid())
);

-- ---- Bookings ----
-- booking_settings: { timezone, services: [{ name, minutes, price }], hours: { mon: "09:00-17:00", ... }, notice_hours, days_ahead }
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  service text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  name text not null,
  email text not null,
  phone text not null default '',
  note text not null default '',
  status text not null default 'confirmed' check (status in ('confirmed', 'canceled')),
  ip_hash text,
  created_at timestamptz not null default now()
);
create index bookings_site_time on public.bookings (site_id, starts_at);
-- Two people can't take the same start time.
create unique index bookings_no_double on public.bookings (site_id, starts_at) where status = 'confirmed';
alter table public.bookings enable row level security;
create policy "site people read bookings" on public.bookings for select using (
  public.owns_site(site_id) or exists (select 1 from public.site_collaborators c where c.site_id = bookings.site_id and c.user_id = auth.uid())
);
