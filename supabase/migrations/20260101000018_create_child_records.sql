-- T-022: atomic profile + family link for a new child. Only the create-child Edge Function
-- (service role) can call it. The child profile starts as 'pending' and has no email anywhere.

create function public.create_child_records(
  p_child uuid, p_parent uuid, p_display_name text, p_grade smallint, p_band public.age_band, p_school text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.parent_declarations where parent_id = p_parent) then
    raise exception 'parent is not registered' using errcode = '42501';
  end if;
  insert into public.profiles (id, role, status, display_name, grade, band, school_text)
    values (p_child, 'student', 'pending', p_display_name, p_grade, p_band, p_school);
  insert into public.families (parent_id, child_id) values (p_parent, p_child);
end $$;

revoke all on function public.create_child_records(uuid, uuid, text, smallint, public.age_band, text)
  from public, anon, authenticated;
grant execute on function public.create_child_records(uuid, uuid, text, smallint, public.age_band, text)
  to service_role;
