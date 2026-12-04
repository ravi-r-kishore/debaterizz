-- Test-only switch for the authenticator-app (MFA) check on the council and operator areas.
-- OFF unless the settings row 'test_mfa_bypass' is true. Even when it is on, it only ever applies to
-- sample accounts whose sign-in email ends in '@example.invalid' (that domain can never receive mail, and
-- real accounts never use it). Real council and operator accounts always need the authenticator app.
-- Turn on in the dev project only, for testing:   insert into public.settings (key, value) values ('test_mfa_bypass', 'true'::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now();
-- Turn off again:                                  update public.settings set value = 'false'::jsonb, updated_at = now() where key = 'test_mfa_bypass';
-- Safe to run twice.

create or replace function public.test_mfa_bypass() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.value = 'true'::jsonb from public.settings s where s.key = 'test_mfa_bypass'), false)
     and coalesce((select u.email like '%@example.invalid' from auth.users u where u.id = auth.uid()), false)
$$;
revoke all on function public.test_mfa_bypass() from public, anon;
grant execute on function public.test_mfa_bypass() to authenticated;

create or replace function public.is_admin_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_council() and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or public.test_mfa_bypass())
$$;
create or replace function public.is_operator_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_operator() and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or public.test_mfa_bypass())
$$;
