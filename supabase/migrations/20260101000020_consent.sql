-- T-024: consent records (PRD section 4). One switch per purpose: account, chat, leaderboard,
-- photo, email_reminders. Each save is a consents row with parent id, time and wording version.
-- Account consent activates the child; revoking it deactivates the child and ends their sessions.
-- Only the child's own parent can call these (checked on the family link, not on the parent's
-- own status, because the parent stays 'pending' until the Operator approves the family in T-026).

create function public.consent_scope_ok(p_scope jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select p_scope is not null
    and jsonb_typeof(p_scope) = 'object'
    and (select count(*) from jsonb_object_keys(p_scope)) = 5
    and jsonb_typeof(p_scope -> 'account') = 'boolean'
    and jsonb_typeof(p_scope -> 'chat') = 'boolean'
    and jsonb_typeof(p_scope -> 'leaderboard') = 'boolean'
    and jsonb_typeof(p_scope -> 'photo') = 'boolean'
    and jsonb_typeof(p_scope -> 'email_reminders') = 'boolean'
$$;

-- Returns 'ok', 'account_required' or 'invalid_scope'.
create function public.save_consent(p_child uuid, p_version text, p_scope jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  version_clean text := btrim(coalesce(p_version, ''));
begin
  if me is null or not exists (
    select 1 from public.families f join public.profiles pp on pp.id = f.parent_id
    where f.parent_id = me and f.child_id = p_child and pp.role = 'parent'
  ) then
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
  return 'ok';
end $$;

-- Withdraws all consent for the child: deactivated at once, and every session ended so the app
-- signs them out on the next refresh. Returns 'ok'.
create function public.revoke_consent(p_child uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not exists (
    select 1 from public.families f join public.profiles pp on pp.id = f.parent_id
    where f.parent_id = me and f.child_id = p_child and pp.role = 'parent'
  ) then
    raise exception 'only the parent of this child can revoke consent' using errcode = '42501';
  end if;
  update public.consents set revoked_at = now() where child_id = p_child and revoked_at is null;
  update public.families set revoked_at = now() where parent_id = me and child_id = p_child;
  update public.profiles set status = 'pending' where id = p_child and role = 'student' and status = 'active';
  delete from auth.sessions where user_id = p_child;
  return 'ok';
end $$;

revoke all on function public.consent_scope_ok(jsonb) from public, anon;
revoke all on function public.save_consent(uuid, text, jsonb) from public, anon;
revoke all on function public.revoke_consent(uuid) from public, anon;
grant execute on function public.save_consent(uuid, text, jsonb) to authenticated;
grant execute on function public.revoke_consent(uuid) to authenticated;
