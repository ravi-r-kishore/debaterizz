-- T-046d: reports, hide and mute (COUNCIL-CONSOLE C-60 to C-67).
--   reports_inbox / report_look      the council's inbox, oldest first
--   report_dismiss                   close a report, reason required
--   report_hide / report_restore     soft hide of a published item; the same member can undo it for 24 hours
--   report_mute                      chat mute for one debate, 24 hours at most
--   report_escalate                  to the Operator and Deputy. The always-escalate categories can only
--                                    be escalated: the council never handles them alone
--   report_note_add / report_notes_for   short private case notes
--   my_reports                       the reporter's thank-you: "looked at", never the outcome
--   hidden_by_council / hidden_review / flag_stale_hides   the Operator's review list and the 7-day reminder
-- Council has no suspend, remove, delete, password reset or parent-contact power here or anywhere:
-- the only things this file lets it change are a status flip to hidden (and back) and a chat mute.
-- Every change goes through these audited functions; direct updates on reports are taken away.

-- 1. The reporter picks a category; the always-escalate ones are listed in report_must_escalate().
alter table public.reports
  add column category text not null default 'other'
    check (category in ('rude', 'spam', 'off_topic', 'other',
                        'safety', 'personal_data', 'bullying', 'contact_child', 'self_harm', 'unlawful'));
grant insert (category) on public.reports to authenticated;
revoke update on public.reports from authenticated;
drop policy reports_update on public.reports;

create function public.report_must_escalate(p_category text) returns boolean
language sql immutable set search_path = '' as $$
  select p_category in ('safety', 'personal_data', 'bullying', 'contact_child', 'self_harm', 'unlawful')
$$;

-- 2. Mutes. Chat posting checks is_muted (policy below). Mutes lapse by themselves.
create table public.chat_mutes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  debate_id uuid not null references public.debates (id) on delete cascade,
  until timestamptz not null,
  reason text not null check (char_length(reason) <= 300),
  muted_by uuid references public.profiles (id) on delete set null,
  report_id uuid references public.reports (id) on delete set null,
  lifted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.chat_mutes enable row level security;
revoke all on public.chat_mutes from public, anon, authenticated;
create index chat_mutes_user_idx on public.chat_mutes (user_id, debate_id);

create function public.is_muted(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_mutes m
    where m.user_id = auth.uid() and m.debate_id = p_debate and m.lifted_at is null and m.until > now())
$$;
revoke all on function public.is_muted(uuid) from public, anon;
grant execute on function public.is_muted(uuid) to authenticated;

drop policy chat_insert on public.chat_messages;
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (user_id = auth.uid() and public.can_post_text(debate_id, true) and not public.is_muted(debate_id));

-- 3. What the council did, and the notes. Read only through the functions below.
create table public.report_actions (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.reports (id) on delete cascade,
  actor uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('dismiss', 'hide', 'mute', 'escalate')),
  reason text not null check (char_length(reason) <= 500),
  item_type text not null,
  item_id uuid not null,
  mute_id bigint references public.chat_mutes (id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  reviewed_outcome text check (reviewed_outcome in ('confirmed', 'restored', 'undone'))
);
alter table public.report_actions enable row level security;
revoke all on public.report_actions from public, anon, authenticated;
create index report_actions_open_idx on public.report_actions (created_at) where reviewed_at is null;
create index report_actions_report_idx on public.report_actions (report_id);

create table public.report_notes (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.reports (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  note text not null check (char_length(note) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.report_notes enable row level security;
revoke all on public.report_notes from public, anon, authenticated;

alter table public.staff_notices drop constraint staff_notices_kind_check;
alter table public.staff_notices add constraint staff_notices_kind_check
  check (kind in ('overdue_review', 'escalated_review', 'escalated_report', 'stale_hide'));

-- 4. Helpers (not callable by clients).
create function public.report_owner(p_type text, p_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case p_type
    when 'motion' then (select submitted_by from public.motions where id = p_id)
    when 'dossier' then (select author_id from public.dossiers where id = p_id)
    when 'resource' then (select submitted_by from public.resources where id = p_id)
    when 'blog_post' then (select author_id from public.blog_posts where id = p_id)
    when 'chat_message' then (select user_id from public.chat_messages where id = p_id)
    when 'link' then (select user_id from public.links where id = p_id)
  end
$$;
create function public.report_item_text(p_type text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(case p_type
    when 'motion' then (select text from public.motions where id = p_id)
    when 'dossier' then (select body_md from public.dossiers where id = p_id)
    when 'resource' then (select title from public.resources where id = p_id)
    when 'blog_post' then (select title from public.blog_posts where id = p_id)
    when 'chat_message' then (select text from public.chat_messages where id = p_id)
    when 'link' then (select title from public.links where id = p_id)
  end, 200)
$$;
revoke all on function public.report_owner(text, uuid) from public, anon, authenticated;
revoke all on function public.report_item_text(text, uuid) from public, anon, authenticated;
revoke all on function public.report_must_escalate(text) from public, anon, authenticated;

-- One guard for dismiss, hide and mute. p_plain = false for escalate (allowed on any category).
create function public.report_guard(p_report uuid, p_plain boolean, p_allow_actioned boolean)
returns public.reports
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.reports;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'only the council can do this' using errcode = '42501';
  end if;
  select * into r from public.reports where id = p_report for update;
  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  if r.status = 'dismissed' or (r.status = 'actioned' and not p_allow_actioned) then
    raise exception 'this report is already closed' using errcode = 'P0001';
  end if;
  if p_plain then
    if public.report_must_escalate(r.category) then
      raise exception 'this kind of report must go to the operator' using errcode = '42501';
    end if;
    if public.report_owner(r.item_type, r.item_id) is not distinct from uid then
      raise exception 'you cannot act on your own item' using errcode = '42501';
    end if;
  end if;
  return r;
end $$;
revoke all on function public.report_guard(uuid, boolean, boolean) from public, anon, authenticated;

create function public.report_reason(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v is null or char_length(v) > 500 then
    raise exception 'a reason of 1 to 500 characters is needed' using errcode = '22023';
  end if;
  return v;
end $$;
revoke all on function public.report_reason(text) from public, anon, authenticated;

-- 5. The inbox.
create function public.reports_inbox(p_status text)
returns table (id uuid, item_type text, category text, must_escalate boolean, status text, age_hours integer,
               item_text text, reporter_name text, created_at timestamptz, escalated boolean, note_count integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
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

create function public.report_look(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_act() then
    raise exception 'only the council can do this' using errcode = '42501';
  end if;
  update public.reports set status = 'in_review' where id = p_report and status = 'open';
end $$;

create function public.report_dismiss(p_report uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  v_reason text;
begin
  r := public.report_guard(p_report, true, false);
  v_reason := public.report_reason(p_reason);
  update public.reports set status = 'dismissed' where id = p_report;
  insert into public.report_actions (report_id, actor, action, reason, item_type, item_id, reviewed_at, reviewed_outcome)
    values (p_report, auth.uid(), 'dismiss', v_reason, r.item_type, r.item_id, now(), 'confirmed');
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'report_dismiss', 'report:' || p_report);
end $$;

-- Hide: published items only. Motions, dossiers, resources, blog posts go to status hidden; a chat
-- message or link is blocked. Authors and staff still see them through the existing policies.
create function public.report_hide(p_report uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  v_reason text;
  n integer;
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
    raise exception 'only a published item can be hidden' using errcode = '22023';
  end if;
  update public.reports set status = 'actioned' where id = p_report;
  insert into public.report_actions (report_id, actor, action, reason, item_type, item_id)
    values (p_report, auth.uid(), 'hide', v_reason, r.item_type, r.item_id);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'report_hide', r.item_type || ':' || r.item_id);
end $$;

-- Puts an item back. Shared by the member's own undo and the Operator's restore.
create function public.report_unhide_item(p_type text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_type = 'motion' then update public.motions set status = 'approved' where id = p_id and status = 'hidden';
  elsif p_type = 'dossier' then update public.dossiers set status = 'approved', updated_at = now() where id = p_id and status = 'hidden';
  elsif p_type = 'resource' then update public.resources set status = 'approved' where id = p_id and status = 'hidden';
  elsif p_type = 'blog_post' then update public.blog_posts set status = 'approved' where id = p_id and status = 'hidden';
  elsif p_type = 'chat_message' then update public.chat_messages set blocked = false where id = p_id;
  elsif p_type = 'link' then update public.links set blocked = false where id = p_id;
  end if;
end $$;
revoke all on function public.report_unhide_item(text, uuid) from public, anon, authenticated;

create function public.report_restore(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a public.report_actions;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'only the council can do this' using errcode = '42501';
  end if;
  select * into a from public.report_actions
    where report_id = p_report and action = 'hide' and reviewed_at is null
    order by id desc limit 1 for update;
  if not found or exists (select 1 from public.report_actions e where e.report_id = p_report and e.action = 'escalate') then
    raise exception 'there is no hide to undo' using errcode = 'P0001';
  end if;
  if a.actor is distinct from uid then
    raise exception 'only the person who hid it can undo it' using errcode = '42501';
  end if;
  if a.created_at < now() - interval '24 hours' then
    raise exception 'the undo time has passed; ask the operator' using errcode = 'P0001';
  end if;
  perform public.report_unhide_item(a.item_type, a.item_id);
  update public.report_actions set reviewed_by = uid, reviewed_at = now(), reviewed_outcome = 'undone' where id = a.id;
  update public.reports set status = 'in_review' where id = p_report;
  insert into public.audit_log (actor, action, target) values (uid, 'report_restore', a.item_type || ':' || a.item_id);
end $$;

create function public.report_mute(p_report uuid, p_hours integer, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  v_reason text;
  v_user uuid;
  v_debate uuid;
  v_mute bigint;
begin
  r := public.report_guard(p_report, true, true);
  v_reason := public.report_reason(p_reason);
  if p_hours is null or p_hours < 1 or p_hours > 24 then
    raise exception 'a mute lasts 1 to 24 hours' using errcode = '22023';
  end if;
  if r.item_type = 'chat_message' then
    select user_id, debate_id into v_user, v_debate from public.chat_messages where id = r.item_id;
  elsif r.item_type = 'link' then
    select user_id, debate_id into v_user, v_debate from public.links where id = r.item_id;
  else
    raise exception 'only chat items can be muted' using errcode = '22023';
  end if;
  if v_user is null then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  -- Staff are not muted by the council.
  if exists (select 1 from public.profiles where id = v_user and role in ('council', 'operator')) then
    raise exception 'staff cannot be muted here; escalate' using errcode = '42501';
  end if;
  insert into public.chat_mutes (user_id, debate_id, until, reason, muted_by, report_id)
    values (v_user, v_debate, now() + make_interval(hours => p_hours), v_reason, auth.uid(), p_report)
    returning id into v_mute;
  update public.reports set status = 'actioned' where id = p_report;
  insert into public.report_actions (report_id, actor, action, reason, item_type, item_id, mute_id)
    values (p_report, auth.uid(), 'mute', v_reason, r.item_type, r.item_id, v_mute);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'report_mute', 'report:' || p_report);
end $$;

create function public.report_escalate(p_report uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  v_note text;
begin
  r := public.report_guard(p_report, false, true);
  v_note := public.report_reason(p_note);
  update public.reports set status = 'actioned' where id = p_report;
  insert into public.report_actions (report_id, actor, action, reason, item_type, item_id)
    values (p_report, auth.uid(), 'escalate', v_note, r.item_type, r.item_id);
  insert into public.staff_notices (to_profile, kind, ref, body)
    select o.id, 'escalated_report', p_report::text, 'A council member escalated a report for your decision.'
    from public.profiles o where o.role = 'operator' and o.status = 'active'
    on conflict (to_profile, kind, ref) do nothing;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'report_escalate', 'report:' || p_report);
end $$;

-- 6. Case notes: short, private, council and operator. The screen warns: no names, no personal data.
create function public.report_note_add(p_report uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.council_can_act() then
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

create function public.report_notes_for(p_report uuid)
returns table (id bigint, note text, created_at timestamptz, is_mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'only the council can read notes' using errcode = '42501';
  end if;
  return query select n.id, n.note, n.created_at, n.author_id is not distinct from auth.uid()
    from public.report_notes n where n.report_id = p_report order by n.created_at, n.id limit 100;
end $$;

-- 7. The reporter's thank-you. No status, reason or outcome comes back, only "looked at".
create function public.my_reports() returns table (id uuid, created_at timestamptz, looked_at boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query select r.id, r.created_at, r.status <> 'open'
    from public.reports r where r.reporter_id = auth.uid() order by r.created_at desc limit 100;
end $$;

-- 8. The Operator's "Hidden by council" list, and the 7-day reminder.
create function public.hidden_by_council()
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
    where a.action in ('hide', 'mute') and a.reviewed_at is null
    order by a.created_at asc limit 200;
end $$;

-- confirm: keep it as the council did. restore: put the item back, or lift the mute.
create function public.hidden_review(p_action bigint, p_decision text) returns void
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
  select * into a from public.report_actions where id = p_action and action in ('hide', 'mute') for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if a.reviewed_at is not null then
    raise exception 'already reviewed' using errcode = 'P0001';
  end if;
  if p_decision = 'restore' then
    if a.action = 'hide' then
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

-- The clock is a parameter so a test can move it. Returns how many new reminders were written.
create function public.flag_stale_hides(p_now timestamptz default now()) returns integer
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
    where a.action in ('hide', 'mute') and a.reviewed_at is null and a.created_at < p_now - interval '7 days'
    on conflict (to_profile, kind, ref) do nothing
    returning 1)
  select count(*)::int into n from ins;
  return n;
end $$;

-- 9. Grants.
revoke all on function public.reports_inbox(text) from public, anon;
revoke all on function public.report_look(uuid) from public, anon;
revoke all on function public.report_dismiss(uuid, text) from public, anon;
revoke all on function public.report_hide(uuid, text) from public, anon;
revoke all on function public.report_restore(uuid) from public, anon;
revoke all on function public.report_mute(uuid, integer, text) from public, anon;
revoke all on function public.report_escalate(uuid, text) from public, anon;
revoke all on function public.report_note_add(uuid, text) from public, anon;
revoke all on function public.report_notes_for(uuid) from public, anon;
revoke all on function public.my_reports() from public, anon;
revoke all on function public.hidden_by_council() from public, anon;
revoke all on function public.hidden_review(bigint, text) from public, anon;
revoke all on function public.flag_stale_hides(timestamptz) from public, anon;
grant execute on function public.reports_inbox(text) to authenticated;
grant execute on function public.report_look(uuid) to authenticated;
grant execute on function public.report_dismiss(uuid, text) to authenticated;
grant execute on function public.report_hide(uuid, text) to authenticated;
grant execute on function public.report_restore(uuid) to authenticated;
grant execute on function public.report_mute(uuid, integer, text) to authenticated;
grant execute on function public.report_escalate(uuid, text) to authenticated;
grant execute on function public.report_note_add(uuid, text) to authenticated;
grant execute on function public.report_notes_for(uuid) to authenticated;
grant execute on function public.my_reports() to authenticated;
grant execute on function public.hidden_by_council() to authenticated;
grant execute on function public.hidden_review(bigint, text) to authenticated;
grant execute on function public.flag_stale_hides(timestamptz) to authenticated, service_role;
