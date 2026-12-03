-- T-051: sign-up and roster (PRD 3.3, 3.4). Students apply as speaker or watcher, mentors as judge.
-- Council assigns 6 speakers (Prop 1 to 3, Opp 1 to 3), up to 2 moderators and up to judges_needed judges.
-- The rules live here, not in the browser.

alter table public.signups add column kind text not null default 'speaker'
  check (kind in ('speaker', 'watcher', 'judge'));

-- one role per person per debate; one person per speaking seat
create unique index debate_roles_one_per_person on public.debate_roles (debate_id, user_id);
create unique index debate_roles_one_per_seat on public.debate_roles (debate_id, side, position) where role = 'speaker';

create function public.apply_to_debate(p_debate uuid, p_kind text, p_side text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_status public.debate_status;
  v_side public.debate_side;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('speaker', 'watcher', 'judge') then
    raise exception 'unknown sign-up type' using errcode = '22023';
  end if;
  if not ((public.is_student() and p_kind in ('speaker', 'watcher')) or (public.is_mentor() and p_kind = 'judge')) then
    raise exception 'not allowed for your account' using errcode = '42501';
  end if;
  if p_side is not null and (p_kind <> 'speaker' or p_side not in ('prop', 'opp')) then
    raise exception 'only speakers choose a side' using errcode = '22023';
  end if;
  v_side := p_side::public.debate_side;
  select status into v_status from public.debates where id = p_debate;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status not in ('scheduled', 'open') then
    raise exception 'sign-ups are closed for this debate' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.debate_roles where debate_id = p_debate and user_id = uid) then
    raise exception 'you already have a place; withdraw first to change' using errcode = 'P0001';
  end if;
  insert into public.signups (debate_id, user_id, kind, preferred_side, status)
    values (p_debate, uid, p_kind, v_side, 'requested')
    on conflict (debate_id, user_id) do update
      set kind = excluded.kind, preferred_side = excluded.preferred_side, status = 'requested';
end $$;

create function public.withdraw_signup(p_debate uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_status public.debate_status; v_had int;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select status into v_status from public.debates where id = p_debate;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status not in ('scheduled', 'open') then
    raise exception 'this debate can no longer be changed' using errcode = 'P0001';
  end if;
  update public.signups set status = 'withdrawn' where debate_id = p_debate and user_id = uid;
  delete from public.debate_roles where debate_id = p_debate and user_id = uid;
  get diagnostics v_had = row_count;
  if v_had > 0 then
    insert into public.audit_log (actor, action, target) values (uid, 'role_unassign', 'debate:' || p_debate || ' user:' || uid);
  end if;
end $$;

create function public.assign_role(p_debate uuid, p_user uuid, p_role text, p_side text, p_position int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_status public.debate_status;
  v_judges smallint;
  v_target public.user_role;
  v_target_status public.profile_status;
  v_side public.debate_side;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('speaker', 'moderator', 'judge') then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  -- lock the debate so two assignments cannot both take the last seat
  select status, judges_needed into v_status, v_judges from public.debates where id = p_debate for update;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status not in ('scheduled', 'open') then
    raise exception 'the roster of this debate is closed' using errcode = 'P0001';
  end if;
  select role, status into v_target, v_target_status from public.profiles where id = p_user;
  if v_target is null or v_target_status <> 'active' then
    raise exception 'that person cannot take a role' using errcode = '22023';
  end if;

  if p_role = 'speaker' then
    if p_side is null or p_side not in ('prop', 'opp') or p_position is null or p_position < 1 or p_position > 3 then
      raise exception 'a speaker needs a side and a position from 1 to 3' using errcode = '22023';
    end if;
    if v_target <> 'student' then
      raise exception 'only students speak' using errcode = '22023';
    end if;
    v_side := p_side::public.debate_side;
    if not exists (select 1 from public.signups where debate_id = p_debate and user_id = p_user
                   and kind = 'speaker' and status <> 'withdrawn') then
      raise exception 'that student did not apply as a speaker' using errcode = 'P0001';
    end if;
  elsif p_role = 'judge' then
    if v_target not in ('mentor', 'council') then
      raise exception 'only mentors or council members judge' using errcode = '22023';
    end if;
  else
    if v_target not in ('student', 'mentor', 'council') then
      raise exception 'that person cannot moderate' using errcode = '22023';
    end if;
  end if;

  if exists (select 1 from public.debate_roles where debate_id = p_debate and user_id = p_user) then
    raise exception 'that person already has a role in this debate' using errcode = 'P0001';
  end if;
  if p_role = 'speaker' and exists (select 1 from public.debate_roles
      where debate_id = p_debate and role = 'speaker' and side = v_side and position = p_position) then
    raise exception 'that seat is taken' using errcode = 'P0001';
  end if;
  if p_role in ('speaker', 'moderator') and
     (select count(*) from public.debate_roles where debate_id = p_debate and role in ('speaker', 'moderator')) >= 8 then
    raise exception 'a debate has at most 8 active roles' using errcode = 'P0001';
  end if;
  if p_role = 'moderator' and
     (select count(*) from public.debate_roles where debate_id = p_debate and role = 'moderator') >= 2 then
    raise exception 'a debate has at most 2 moderators' using errcode = 'P0001';
  end if;
  if p_role = 'judge' and
     (select count(*) from public.debate_roles where debate_id = p_debate and role = 'judge') >= v_judges then
    raise exception 'this debate already has all its judges' using errcode = 'P0001';
  end if;

  insert into public.debate_roles (debate_id, user_id, role, side, position)
    values (p_debate, p_user, p_role, case when p_role = 'speaker' then v_side end,
            case when p_role = 'speaker' then p_position::smallint end);
  update public.signups set status = 'confirmed' where debate_id = p_debate and user_id = p_user;
  insert into public.audit_log (actor, action, target)
    values (uid, 'role_assign', 'debate:' || p_debate || ' user:' || p_user || ' ' || p_role);
end $$;

create function public.unassign_role(p_debate uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_status public.debate_status; v_n int;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select status into v_status from public.debates where id = p_debate for update;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status not in ('scheduled', 'open') then
    raise exception 'the roster of this debate is closed' using errcode = 'P0001';
  end if;
  delete from public.debate_roles where debate_id = p_debate and user_id = p_user;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'that person has no role here' using errcode = 'P0002'; end if;
  update public.signups set status = 'requested' where debate_id = p_debate and user_id = p_user and status = 'confirmed';
  insert into public.audit_log (actor, action, target)
    values (uid, 'role_unassign', 'debate:' || p_debate || ' user:' || p_user);
end $$;

revoke all on function public.apply_to_debate(uuid, text, text) from public, anon;
revoke all on function public.withdraw_signup(uuid) from public, anon;
revoke all on function public.assign_role(uuid, uuid, text, text, int) from public, anon;
revoke all on function public.unassign_role(uuid, uuid) from public, anon;
grant execute on function public.apply_to_debate(uuid, text, text), public.withdraw_signup(uuid),
  public.assign_role(uuid, uuid, text, text, int), public.unassign_role(uuid, uuid) to authenticated;
