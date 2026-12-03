-- T-091: the report button (PRD 7, 12.6). One function, submit_report, is the only way to report.
--  * any signed-in active person (student, mentor, parent, staff) can report a published item they do not own;
--  * one report per person per item; ten an hour at most;
--  * two different people reporting the same published item hides it until the council looks
--    (setting reports.autohide_after, default 2); the hide is recorded as an "auto_hide" action with no person;
--  * the council dismissing every open report on an auto-hidden item puts it back; hiding it keeps it hidden;
--    the Operator sees every auto hide in "Hidden by council" and can confirm or restore it;
--  * a safety category (see report_must_escalate) tells the Operator at once, with no report text in the notice;
--  * the Operator can read the inbox and the case notes (acting on reports is still the council's and T-093's job).
-- Direct inserts into reports are taken away.

alter table public.report_actions drop constraint report_actions_action_check;
alter table public.report_actions add constraint report_actions_action_check
  check (action in ('dismiss', 'hide', 'mute', 'escalate', 'auto_hide'));

drop policy reports_insert on public.reports;
revoke insert on public.reports from authenticated;
revoke insert (item_type, item_id, reporter_id, reason, category) on public.reports from authenticated;

create function public.report_autohide_after() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select greatest((s.value #>> '{}')::int, 2) from public.settings s
    where s.key = 'reports.autohide_after' and jsonb_typeof(s.value) = 'number'), 2)
$$;
revoke all on function public.report_autohide_after() from public, anon, authenticated;

-- Is this item published, so that others can see it (and so report it)?
create function public.report_item_live(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case p_type
    when 'motion' then (select status = 'approved' from public.motions where id = p_id)
    when 'dossier' then (select status = 'approved' from public.dossiers where id = p_id)
    when 'dossier_link' then (select status = 'approved' from public.dossiers where id = p_id)
    when 'resource' then (select status = 'approved' from public.resources where id = p_id)
    when 'blog_post' then (select status = 'approved' from public.blog_posts where id = p_id)
    when 'chat_message' then (select not blocked from public.chat_messages where id = p_id)
    when 'link' then (select not blocked from public.links where id = p_id)
  end, false)
$$;
revoke all on function public.report_item_live(text, uuid) from public, anon, authenticated;

create function public.submit_report(p_type text, p_id uuid, p_category text, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_owner uuid;
  v_id uuid;
  v_people integer;
  n integer;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_type is null or p_type not in ('motion', 'dossier', 'dossier_link', 'resource', 'blog_post', 'chat_message', 'link') then
    raise exception 'unknown kind of item' using errcode = '22023';
  end if;
  if p_category is null or p_category not in ('rude', 'spam', 'off_topic', 'other',
       'safety', 'personal_data', 'bullying', 'contact_child', 'self_harm', 'unlawful') then
    raise exception 'unknown category' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'the note is too long' using errcode = '22023';
  end if;
  if not public.report_item_live(p_type, p_id) then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  v_owner := public.report_owner(case when p_type = 'dossier_link' then 'dossier' else p_type end, p_id);
  if v_owner is not distinct from uid then
    raise exception 'you cannot report your own item' using errcode = '42501';
  end if;
  if exists (select 1 from public.reports where reporter_id = uid and item_type = p_type and item_id = p_id) then
    raise exception 'you already reported this' using errcode = 'P0001';
  end if;
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many reports; try again later' using errcode = 'P0001';
  end if;

  insert into public.reports (item_type, item_id, reporter_id, reason, category)
    values (p_type, p_id, uid, v_reason, p_category) returning id into v_id;

  if public.report_must_escalate(p_category) then
    insert into public.staff_notices (to_profile, kind, ref, body)
      select o.id, 'escalated_report', v_id::text, 'A report in a safety category needs your decision.'
      from public.profiles o where o.role = 'operator' and o.status = 'active'
      on conflict (to_profile, kind, ref) do nothing;
  end if;

  -- two different people hide a published item until the council looks (links inside dossiers are not hidden)
  if p_type <> 'dossier_link' then
    select count(distinct r.reporter_id) into v_people from public.reports r
      where r.item_type = p_type and r.item_id = p_id and r.status <> 'dismissed' and r.reporter_id is not null;
    if v_people >= public.report_autohide_after() then
      if p_type = 'motion' then update public.motions set status = 'hidden' where id = p_id and status = 'approved';
      elsif p_type = 'dossier' then update public.dossiers set status = 'hidden', updated_at = now() where id = p_id and status = 'approved';
      elsif p_type = 'resource' then update public.resources set status = 'hidden' where id = p_id and status = 'approved';
      elsif p_type = 'blog_post' then update public.blog_posts set status = 'hidden' where id = p_id and status = 'approved';
      elsif p_type = 'chat_message' then update public.chat_messages set blocked = true where id = p_id and not blocked;
      elsif p_type = 'link' then update public.links set blocked = true where id = p_id and not blocked;
      end if;
      get diagnostics n = row_count;
      if n > 0 then
        insert into public.report_actions (report_id, actor, action, reason, item_type, item_id)
          values (v_id, null, 'auto_hide', 'Reported by ' || v_people || ' different people', p_type, p_id);
        insert into public.audit_log (actor, action, target) values (null, 'report_auto_hide', p_type || ':' || p_id);
      end if;
    end if;
  end if;
  return v_id;
end $$;

-- The council: dismissing the last open report on an auto-hidden item puts it back.
create or replace function public.report_dismiss(p_report uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  v_reason text;
  a public.report_actions;
begin
  r := public.report_guard(p_report, true, false);
  v_reason := public.report_reason(p_reason);
  update public.reports set status = 'dismissed' where id = p_report;
  insert into public.report_actions (report_id, actor, action, reason, item_type, item_id, reviewed_at, reviewed_outcome)
    values (p_report, auth.uid(), 'dismiss', v_reason, r.item_type, r.item_id, now(), 'confirmed');
  select * into a from public.report_actions
    where action = 'auto_hide' and item_type = r.item_type and item_id = r.item_id and reviewed_at is null
    order by id desc limit 1 for update;
  if found and not exists (select 1 from public.reports x
        where x.item_type = r.item_type and x.item_id = r.item_id and x.status in ('open', 'in_review')) then
    perform public.report_unhide_item(r.item_type, r.item_id);
    update public.report_actions set reviewed_by = auth.uid(), reviewed_at = now(), reviewed_outcome = 'restored' where id = a.id;
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'report_dismiss', 'report:' || p_report);
end $$;

-- The council: hiding an item that is already auto-hidden keeps it hidden and settles the auto hide.
create or replace function public.report_hide(p_report uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  v_reason text;
  n integer;
  v_auto bigint;
begin
  r := public.report_guard(p_report, true, false);
  v_reason := public.report_reason(p_reason);
  if r.item_type = 'motion' then update public.motions set status = 'hidden' where id = r.item_id and status = 'approved';
  elsif r.item_type = 'dossier' then update public.dossiers set status = 'hidden', updated_at = now() where id = r.item_id and status = 'approved';
  elsif r.item_type = 'resource' then update public.resources set status = 'hidden' where id = r.item_id and status = 'approved';
  elsif r.item_type = 'blog_post' then update public.blog_posts set status = 'hidden' where id = r.item_id and status = 'approved';
  elsif r.item_type = 'chat_message' then update public.chat_messages set blocked = true where id = r.item_id and not blocked;
  elsif r.item_type = 'link' then update public.links set blocked = true where id = r.item_id and not blocked;
  else
    raise exception 'this kind of item cannot be hidden here; escalate it' using errcode = '22023';
  end if;
  get diagnostics n = row_count;
  if n = 0 then
    select id into v_auto from public.report_actions
      where action = 'auto_hide' and item_type = r.item_type and item_id = r.item_id and reviewed_at is null
      order by id desc limit 1 for update;
    if v_auto is null then
      raise exception 'only a published item can be hidden' using errcode = '22023';
    end if;
    update public.report_actions set reviewed_by = auth.uid(), reviewed_at = now(), reviewed_outcome = 'confirmed' where id = v_auto;
  end if;
  update public.reports set status = 'actioned' where id = p_report;
  insert into public.report_actions (report_id, actor, action, reason, item_type, item_id)
    values (p_report, auth.uid(), 'hide', v_reason, r.item_type, r.item_id);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'report_hide', r.item_type || ':' || r.item_id);
end $$;

-- The Operator's list now includes auto hides.
create or replace function public.hidden_by_council()
returns table (id bigint, action text, item_type text, item_text text, reason text, council_name text,
               created_at timestamptz, days_waiting integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  return query
    select a.id, a.action, a.item_type, public.report_item_text(a.item_type, a.item_id), a.reason,
           (select p.display_name from public.profiles p where p.id = a.actor), a.created_at,
           (extract(epoch from (now() - a.created_at)) / 86400)::int
    from public.report_actions a
    where a.action in ('hide', 'mute', 'auto_hide') and a.reviewed_at is null
    order by a.created_at asc limit 200;
end $$;

create or replace function public.hidden_review(p_action bigint, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a public.report_actions;
begin
  if uid is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('confirm', 'restore') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  select * into a from public.report_actions where id = p_action and action in ('hide', 'mute', 'auto_hide') for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if a.reviewed_at is not null then
    raise exception 'already reviewed' using errcode = 'P0001';
  end if;
  if p_decision = 'restore' then
    if a.action in ('hide', 'auto_hide') then
      perform public.report_unhide_item(a.item_type, a.item_id);
    else
      update public.chat_mutes set lifted_at = now() where id = a.mute_id;
    end if;
  end if;
  update public.report_actions
    set reviewed_by = uid, reviewed_at = now(), reviewed_outcome = case p_decision when 'confirm' then 'confirmed' else 'restored' end
    where id = p_action;
  insert into public.audit_log (actor, action, target) values (uid, 'hidden_review_' || p_decision, 'report_action:' || p_action);
end $$;

-- Inbox and notes: the Operator and Deputy can read; adding a note is for the acting council or the Operator.
create or replace function public.reports_inbox(p_status text)
returns table (id uuid, item_type text, category text, must_escalate boolean, status text, age_hours integer,
               item_text text, reporter_name text, created_at timestamptz, escalated boolean, note_count integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (public.council_can_view() or public.is_operator_mfa()) then
    raise exception 'only the council can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.item_type, r.category, public.report_must_escalate(r.category), r.status::text,
           (extract(epoch from (now() - r.created_at)) / 3600)::int,
           public.report_item_text(r.item_type, r.item_id),
           (select p.display_name from public.profiles p where p.id = r.reporter_id),
           r.created_at,
           exists (select 1 from public.report_actions a where a.report_id = r.id and a.action = 'escalate'),
           (select count(*)::int from public.report_notes n where n.report_id = r.id)
    from public.reports r
    where p_status is null or r.status::text = p_status
    order by r.created_at asc
    limit 200;
end $$;

create or replace function public.report_notes_for(p_report uuid)
returns table (id bigint, note text, created_at timestamptz, is_mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (public.council_can_view() or public.is_operator_mfa()) then
    raise exception 'only the council can read notes' using errcode = '42501';
  end if;
  return query select n.id, n.note, n.created_at, n.author_id is not distinct from auth.uid()
    from public.report_notes n where n.report_id = p_report order by n.created_at, n.id limit 100;
end $$;

create or replace function public.report_note_add(p_report uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not (public.council_can_act() or public.is_operator_mfa()) then
    raise exception 'only the council can do this' using errcode = '42501';
  end if;
  if v is null or char_length(v) > 300 then
    raise exception 'a note of 1 to 300 characters is needed' using errcode = '22023';
  end if;
  if not exists (select 1 from public.reports where id = p_report) then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  insert into public.report_notes (report_id, author_id, note) values (p_report, auth.uid(), v);
end $$;

-- The 7-day reminder now covers auto hides too.
create or replace function public.flag_stale_hides(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not (public.is_operator_mfa() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'only the operator or the scheduled job can do this' using errcode = '42501';
  end if;
  with ins as (
    insert into public.staff_notices (to_profile, kind, ref, body)
    select o.id, 'stale_hide', a.id::text, 'A hide or mute has waited more than 7 days for your review.'
    from public.report_actions a
    cross join (select id from public.profiles where role = 'operator' and status = 'active') o
    where a.action in ('hide', 'mute', 'auto_hide') and a.reviewed_at is null and a.created_at < p_now - interval '7 days'
    on conflict (to_profile, kind, ref) do nothing
    returning 1)
  select count(*)::int into n from ins;
  return n;
end $$;

revoke all on function public.submit_report(text, uuid, text, text) from public, anon;
grant execute on function public.submit_report(text, uuid, text, text) to authenticated;
