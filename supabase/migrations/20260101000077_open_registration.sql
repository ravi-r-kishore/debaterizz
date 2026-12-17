-- Redesign feedback 2026-12-17 (Ravi decided): open registration and Grades 5 to 12.
-- 1. A parent no longer needs an invite code. register_parent(name, declaration) does everything the
--    three-argument version did except redeem a code. The parent still starts as 'pending', the
--    declaration is still stored with a server time, every child still needs the parent's consent
--    (save_consent), and the Operator still checks each family (decide_family). The old
--    three-argument function stays, so an invite code still works if the council hands one out.
-- 2. profiles.grade now allows Grade 5 (junior band is Grades 5 to 8).

create function public.register_parent(p_display_name text, p_declaration_version text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  existing public.user_role;
  name_clean text := btrim(coalesce(p_display_name, ''));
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
  insert into public.parent_declarations (parent_id, declaration_version)
    values (me, btrim(p_declaration_version));
  return 'ok';
end $$;

revoke all on function public.register_parent(text, text) from public, anon;
grant execute on function public.register_parent(text, text) to authenticated;

alter table public.profiles drop constraint if exists profiles_grade_check;
alter table public.profiles add constraint profiles_grade_check check (grade between 5 and 12);
