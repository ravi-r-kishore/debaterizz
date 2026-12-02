-- T-025: parent actions. Rename a child, change or withdraw consent, reset the child's password.
-- Every action writes an audit_log row (who, what, "table:id" only, no personal data).
-- Only the child's own parent can act; the family link is the check. The password reset itself
-- runs in the reset-child-password Edge Function, which uses the service-only helpers below.

-- Internal: append one audit row. Not callable by any client role.
create function public.audit_parent_action(p_actor uuid, p_action text, p_target text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, target) values (p_actor, p_action, p_target)
$$;
revoke all on function public.audit_parent_action(uuid, text, text) from public, anon, authenticated;

-- True when p_parent is a parent whose family row links to p_child.
create function public.parent_owns_child(p_parent uuid, p_child uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.families f join public.profiles pp on pp.id = f.parent_id
    where f.parent_id = p_parent and f.child_id = p_child and pp.role = 'parent')
$$;
revoke all on function public.parent_owns_child(uuid, uuid) from public, anon, authenticated;
grant execute on function public.parent_owns_child(uuid, uuid) to service_role;

create function public.record_parent_action(p_parent uuid, p_action text, p_target text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_action not in ('reset_child_password') or not exists (select 1 from public.profiles where id = p_parent and role = 'parent') then
    raise exception 'not an allowed parent action' using errcode = '42501';
  end if;
  perform public.audit_parent_action(p_parent, p_action, p_target);
end $$;
revoke all on function public.record_parent_action(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_parent_action(uuid, text, text) to service_role;

create function public.end_child_sessions(p_child uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_child
$$;
revoke all on function public.end_child_sessions(uuid) from public, anon, authenticated;
grant execute on function public.end_child_sessions(uuid) to service_role;

-- Returns 'ok' or 'name_invalid'.
create function public.set_child_display_name(p_child uuid, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  clean text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null or not public.parent_owns_child(auth.uid(), p_child) then
    raise exception 'only the parent of this child can rename them' using errcode = '42501';
  end if;
  if char_length(clean) not between 1 and 40 then
    return 'name_invalid';
  end if;
  update public.profiles set display_name = clean where id = p_child and role = 'student';
  perform public.audit_parent_action(auth.uid(), 'rename_child', 'profiles:' || p_child::text);
  return 'ok';
end $$;
revoke all on function public.set_child_display_name(uuid, text) from public, anon;
grant execute on function public.set_child_display_name(uuid, text) to authenticated;

-- Consent functions from T-024, now audited. Same behaviour otherwise.
create or replace function public.save_consent(p_child uuid, p_version text, p_scope jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  version_clean text := btrim(coalesce(p_version, ''));
begin
  if me is null or not public.parent_owns_child(me, p_child) then
    raise exception 'only the parent of this child can save consent' using errcode = '42501';
  end if;
  if char_length(version_clean) not between 1 and 40 or not public.consent_scope_ok(p_scope) then
    return 'invalid_scope';
  end if;
  if not (p_scope ->> 'account')::boolean then
    return 'account_required';
  end if;

  update public.consents set revoked_at = now() where child_id = p_child and revoked_at is null;
  insert into public.consents (parent_id, child_id, version, scope)
    values (me, p_child, version_clean, p_scope);
  update public.families
    set consent_version = version_clean,
        consent_scope = p_scope - 'account',
        consented_at = now(),
        revoked_at = null
    where parent_id = me and child_id = p_child;
  update public.profiles set status = 'active' where id = p_child and role = 'student' and status = 'pending';
  perform public.audit_parent_action(me, 'save_consent', 'profiles:' || p_child::text);
  return 'ok';
end $$;

create or replace function public.revoke_consent(p_child uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not public.parent_owns_child(me, p_child) then
    raise exception 'only the parent of this child can revoke consent' using errcode = '42501';
  end if;
  update public.consents set revoked_at = now() where child_id = p_child and revoked_at is null;
  update public.families set revoked_at = now() where parent_id = me and child_id = p_child;
  update public.profiles set status = 'pending' where id = p_child and role = 'student' and status = 'active';
  delete from auth.sessions where user_id = p_child;
  perform public.audit_parent_action(me, 'revoke_consent', 'profiles:' || p_child::text);
  return 'ok';
end $$;
