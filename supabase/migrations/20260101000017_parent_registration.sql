-- T-020: parent registration (database side).
-- A signed-in auth user (Google or email) calls register_parent() with a valid invite code and
-- the version of the adult-and-guardian declaration they accepted. The profile is created as
-- role parent, status pending; the declaration is stored with a server timestamp. No families row
-- is made here: a families row links a parent to a child, so it is created by create-child (T-022).
-- Failures return a status text (not an exception) so wrong-guess logging in redeem_invite persists.

create table public.parent_declarations (
  parent_id uuid primary key references public.profiles (id) on delete cascade,
  declaration_version text not null check (char_length(declaration_version) between 1 and 40),
  declared_at timestamptz not null default now()
);
alter table public.parent_declarations enable row level security;
revoke all on public.parent_declarations from anon, authenticated;
grant select on public.parent_declarations to authenticated;
create policy parent_declarations_read_own on public.parent_declarations for select to authenticated
  using (parent_id = auth.uid());

-- Returns 'ok', 'invalid', 'locked', 'declaration_required', 'name_required' or 'already_registered'.
create function public.register_parent(p_display_name text, p_declaration_version text, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  existing public.user_role;
  name_clean text := btrim(coalesce(p_display_name, ''));
  result text;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select role into existing from public.profiles where id = me;
  if found and existing <> 'parent' then
    raise exception 'only a new or parent account can register as a parent' using errcode = '42501';
  end if;
  if exists (select 1 from public.parent_declarations where parent_id = me) then
    return 'already_registered';
  end if;
  if char_length(btrim(coalesce(p_declaration_version, ''))) = 0 then
    return 'declaration_required';
  end if;
  if char_length(name_clean) not between 1 and 40 then
    return 'name_required';
  end if;
  insert into public.profiles (id, role, status, display_name)
    values (me, 'parent', 'pending', name_clean)
    on conflict (id) do nothing;
  result := public.redeem_invite(p_code);
  if result <> 'ok' then
    return result;
  end if;
  insert into public.parent_declarations (parent_id, declaration_version)
    values (me, btrim(p_declaration_version));
  return 'ok';
end $$;

revoke all on function public.register_parent(text, text, text) from public, anon;
grant execute on function public.register_parent(text, text, text) to authenticated;
