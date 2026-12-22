-- "Show me first": a change the owner asked to look at before it goes live waits in pending_html, like a refresh.
alter table public.sites drop constraint if exists sites_pending_kind_check;
alter table public.sites add constraint sites_pending_kind_check check (pending_kind in ('refresh', 'redesign', 'edit'));

-- The owner can take a site offline and put it back. Its status, history and address stay as they are.
alter table public.sites add column offline boolean not null default false;

-- How the site looks on Google and when its link is shared: { title, description, image, hidden }
alter table public.sites add column seo jsonb not null default '{}';
