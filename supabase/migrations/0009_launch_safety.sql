-- Launch safety: who can write what, plan purchases counted once, and site updates that can't get stuck.

-- Sites are written only by Webster's server, which checks the plan, the site limit and who pays.
-- Before this, a signed-in customer could write to their rows straight through Supabase's API and skip those checks.
drop policy "own sites" on public.sites;
create policy "own sites" on public.sites for select using (auth.uid() = owner_id);
revoke insert, update, delete on public.sites from anon, authenticated;

-- The server checks new agent names (rude-name filter), so it does the renaming too.
revoke update (agent_name) on public.profiles from authenticated;

-- Devices are added by the server, which checks the address. Owners can still see and remove their own.
drop policy "own push subscriptions" on public.push_subscriptions;
create policy "see own push subscriptions" on public.push_subscriptions for select using (auth.uid() = user_id);
create policy "remove own push subscriptions" on public.push_subscriptions for delete using (auth.uid() = user_id);

-- One row per paid one-time plan, keyed by Stripe Checkout session, so a repeated webhook never adds time twice.
create table public.plan_purchases (
  session_id text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  plan text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.plan_purchases enable row level security;
create policy "own plan purchases" on public.plan_purchases for select using (user_id = auth.uid());

-- When the agent started on a site, so two updates can't run at once and one that was cut off doesn't lock the site.
alter table public.sites add column building_since timestamptz;

-- Records a paid one-time plan and turns it on, both or neither. Buying the same plan again before it ends adds the
-- new months to the end; any other plan starts today. A session that was already counted changes nothing.
create function public.record_plan_purchase(p_session text, p_user uuid, p_plan text, p_months int)
returns table (ends_at timestamptz, is_new boolean)
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  starts timestamptz := now();
  seen timestamptz;
begin
  select * into me from public.profiles where id = p_user for update;
  if not found then raise exception 'No profile %', p_user; end if;
  select p.expires_at into seen from public.plan_purchases p where p.session_id = p_session;
  if seen is not null then
    return query select seen, false;
    return;
  end if;
  if me.plan = p_plan and me.plan_status = 'active' and me.plan_expires_at > now() then
    starts := me.plan_expires_at;
  end if;
  seen := starts + make_interval(months => p_months);
  insert into public.plan_purchases (session_id, user_id, plan, expires_at) values (p_session, p_user, p_plan, seen);
  update public.profiles
    set plan = p_plan, plan_status = 'active', plan_expires_at = seen, expiry_reminder_sent_at = null
    where id = p_user;
  return query select seen, true;
end $$;
revoke execute on function public.record_plan_purchase(text, uuid, text, int) from public, anon, authenticated;
grant execute on function public.record_plan_purchase(text, uuid, text, int) to service_role;

-- Proof of what a customer agreed to is kept for 3 years, even after they delete their account.
alter table public.consents drop constraint consents_user_id_fkey;
alter table public.consents add column email text;

-- The once-a-year reminder that Standard renews every month (Terms, Section 4).
alter table public.profiles add column renewal_reminder_sent_at timestamptz;
