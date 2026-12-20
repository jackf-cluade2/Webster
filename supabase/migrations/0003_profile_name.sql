-- The customer's own name, shown at the bottom of the sidebar and in Settings.
alter table public.profiles add column full_name text not null default '';
grant update (full_name) on public.profiles to authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, left(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), 60));
  if new.raw_user_meta_data ? 'terms_accepted_at' then
    insert into public.consents (user_id, kind, wording, created_at)
    values (new.id, 'terms',
            'Agreed to the Terms of Service and Privacy Policy, version ' || coalesce(new.raw_user_meta_data->>'terms_version', 'unknown'),
            (new.raw_user_meta_data->>'terms_accepted_at')::timestamptz);
  end if;
  return new;
end;
$$;
