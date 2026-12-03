-- T-053: the Meet link (PRD 3.4, 13). Set by a rostered moderator or acting council, validated
-- here, read only through get_meet_link() (rostered users and council). The audit row never holds the link.

create function public.meet_link_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p ~ '^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
$$;

-- Stops any direct write by a signed-in user from storing something else.
create function public.debates_meet_link_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.meet_link is not null
     and (tg_op = 'INSERT' or new.meet_link is distinct from old.meet_link)
     and not public.meet_link_ok(new.meet_link) then
    raise exception 'that is not a Google Meet link' using errcode = '22023';
  end if;
  return new;
end $$;

create trigger debates_meet_link_guard before insert or update on public.debates
  for each row execute function public.debates_meet_link_guard();

create function public.set_meet_link(p_debate uuid, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_status public.debate_status;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not (public.council_can_act() or exists (
      select 1 from public.debate_roles where debate_id = p_debate and user_id = uid and role = 'moderator')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_link is not null and not public.meet_link_ok(p_link) then
    raise exception 'that is not a Google Meet link' using errcode = '22023';
  end if;
  select status into v_status from public.debates where id = p_debate for update;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status in ('finished', 'cancelled') then
    raise exception 'this debate is over' using errcode = 'P0001';
  end if;
  update public.debates set meet_link = p_link where id = p_debate;
  insert into public.audit_log (actor, action, target)
    values (uid, 'meet_link_set', 'debate:' || p_debate || case when p_link is null then ' cleared' else '' end);
end $$;

revoke all on function public.set_meet_link(uuid, text) from public, anon;
revoke all on function public.meet_link_ok(text) from public, anon;
grant execute on function public.set_meet_link(uuid, text) to authenticated;
