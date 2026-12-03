-- T-093e: Hidden by council, takedowns, outside complaints, reports over 48 hours (OPERATOR-CONSOLE O-60 to O-63). Data side.
--  hidden_review(action, 'confirm' | 'restore' | 'escalate')   escalate keeps it hidden and opens a level 2 incident record
--  takedown_request / takedown_pending / takedown_cancel / takedown_confirm   permanent removal, a second adult confirms,
--      nothing is removed before then. The text goes to takedown_copies for takedown.days (default 90) and is then deleted.
--  takedown_copies_list / takedown_copy_get / takedown_purge(at)   the restricted copy (reads are logged); the purge is nightly
--  submit_outside_complaint(...)   anyone, with or without an account (rate limited). Lands in escalations_list.
--  outside_complaints_list / outside_complaint_close / outside_complaint_escalate
--  reports_over_48h()              open reports the council has not closed
-- Takedown removes content only. Chat messages and links are deleted; a motion, dossier, resource or blog post is blanked
-- and set to hidden so a later "restore" can never bring the text back. Past versions of a dossier are deleted too.
-- The audit log holds ids only, never text.

-- ---------- hidden by council: add Escalate ----------
create or replace function public.hidden_review(p_action bigint, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a public.report_actions;
  v_incident bigint;
begin
  if uid is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('confirm', 'restore', 'escalate') then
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
  if p_decision = 'escalate' then
    insert into public.incidents (level, source, ref, content_copy, opened_by)
      values (2, 'report', 'report_action:' || p_action, coalesce(public.report_item_text(a.item_type, a.item_id), ''), uid)
      returning id into v_incident;
    perform public.incident_log(v_incident, 'opened', 'Escalated from Hidden by council.');
    perform public.incident_log(v_incident, 'item_hidden', 'The item stays hidden while this is looked at.');
  end if;
  update public.report_actions
    set reviewed_by = uid, reviewed_at = now(),
        reviewed_outcome = case p_decision when 'restore' then 'restored' else 'confirmed' end
    where id = p_action;
  insert into public.audit_log (actor, action, target) values (uid, 'hidden_review_' || p_decision, 'report_action:' || p_action);
end $$;

-- ---------- takedown ----------
create table public.takedowns (
  id bigint generated always as identity primary key,
  item_type text not null check (item_type in ('motion', 'dossier', 'resource', 'blog_post', 'chat_message', 'link')),
  item_id uuid not null,
  reason text not null check (char_length(reason) between 10 and 300),
  requested_by uuid references public.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  cancelled_at timestamptz
);
alter table public.takedowns enable row level security;
revoke all on public.takedowns from public, anon, authenticated;
create unique index takedowns_one_open on public.takedowns (item_type, item_id)
  where confirmed_at is null and cancelled_at is null;

create table public.takedown_copies (
  id bigint generated always as identity primary key,
  takedown_id bigint references public.takedowns (id) on delete set null,
  item_type text not null,
  item_id uuid not null,
  author uuid references public.profiles (id) on delete set null,
  copy text not null,
  taken_down_at timestamptz not null default now(),
  delete_after timestamptz not null
);
alter table public.takedown_copies enable row level security;
revoke all on public.takedown_copies from public, anon, authenticated;

create function public.takedown_item_copy(p_type text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case p_type
    when 'motion' then (select text from public.motions where id = p_id)
    when 'dossier' then (select body_md from public.dossiers where id = p_id)
    when 'resource' then (select title from public.resources where id = p_id)
    when 'blog_post' then (select title || E'\n' || body_md from public.blog_posts where id = p_id)
    when 'chat_message' then (select text from public.chat_messages where id = p_id)
    when 'link' then (select title || ' ' || url from public.links where id = p_id)
  end
$$;
revoke all on function public.takedown_item_copy(text, uuid) from public, anon, authenticated;

create function public.takedown_request(p_type text, p_id uuid, p_reason text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  r text;
  v_id bigint;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  if p_type not in ('motion', 'dossier', 'resource', 'blog_post', 'chat_message', 'link') then
    raise exception 'this kind of item cannot be taken down here' using errcode = '22023';
  end if;
  if public.takedown_item_copy(p_type, p_id) is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  begin
    insert into public.takedowns (item_type, item_id, reason, requested_by) values (p_type, p_id, r, auth.uid())
      returning id into v_id;
  exception when unique_violation then
    raise exception 'a takedown for this item is already waiting' using errcode = '22023';
  end;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'takedown_requested', p_type || ':' || p_id);
  return v_id;
end $$;

create function public.takedown_pending()
returns table (id bigint, item_type text, item_id uuid, reason text, requested_at timestamptz, mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select t.id, t.item_type, t.item_id, t.reason, t.requested_at, t.requested_by = auth.uid()
    from public.takedowns t where t.confirmed_at is null and t.cancelled_at is null order by t.requested_at;
end $$;

create function public.takedown_cancel(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  update public.takedowns set cancelled_at = now() where id = p_id and confirmed_at is null and cancelled_at is null;
  if not found then
    raise exception 'no such waiting takedown' using errcode = '22023';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'takedown_cancelled', 'takedowns:' || p_id);
end $$;

create function public.takedown_confirm(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.takedowns;
  v_copy text;
  v_author uuid;
  days integer := coalesce((select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::int end
                              from public.settings s where s.key = 'takedown.days'), 90);
begin
  perform public.require_seat();
  select * into t from public.takedowns where id = p_id for update;
  if not found or t.confirmed_at is not null or t.cancelled_at is not null then
    raise exception 'no such waiting takedown' using errcode = '22023';
  end if;
  if t.requested_by is not distinct from auth.uid() then
    raise exception 'a second adult must confirm' using errcode = '42501';
  end if;
  v_copy := public.takedown_item_copy(t.item_type, t.item_id);
  if v_copy is null then
    raise exception 'the item is already gone' using errcode = 'P0002';
  end if;
  v_author := case t.item_type
    when 'motion' then (select submitted_by from public.motions where id = t.item_id)
    when 'dossier' then (select author_id from public.dossiers where id = t.item_id)
    when 'blog_post' then (select author_id from public.blog_posts where id = t.item_id)
    when 'chat_message' then (select user_id from public.chat_messages where id = t.item_id)
    when 'link' then (select user_id from public.links where id = t.item_id)
  end;
  insert into public.takedown_copies (takedown_id, item_type, item_id, author, copy, delete_after)
    values (p_id, t.item_type, t.item_id, v_author, v_copy, now() + make_interval(days => days));
  if t.item_type = 'motion' then
    update public.motions set text = '[Removed]', status = 'hidden' where id = t.item_id;
  elsif t.item_type = 'dossier' then
    update public.dossiers set body_md = '', status = 'hidden', updated_at = now() where id = t.item_id;
    delete from public.dossier_versions where dossier_id = t.item_id;
  elsif t.item_type = 'resource' then
    update public.resources set title = '[Removed]', status = 'hidden' where id = t.item_id;
  elsif t.item_type = 'blog_post' then
    update public.blog_posts set title = '[Removed]', body_md = '', status = 'hidden' where id = t.item_id;
  elsif t.item_type = 'chat_message' then
    delete from public.chat_messages where id = t.item_id;
  else
    delete from public.links where id = t.item_id;
  end if;
  -- Close what was waiting on the item: reports and the Hidden by council entry.
  update public.reports set status = 'actioned' where item_type = t.item_type and item_id = t.item_id and status in ('open', 'in_review');
  update public.report_actions set reviewed_by = auth.uid(), reviewed_at = now(), reviewed_outcome = 'confirmed'
    where item_type = t.item_type and item_id = t.item_id and reviewed_at is null and action in ('hide', 'auto_hide');
  update public.takedowns set confirmed_by = auth.uid(), confirmed_at = now() where id = p_id;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'takedown_confirmed', t.item_type || ':' || t.item_id);
end $$;

create function public.takedown_copies_list()
returns table (id bigint, item_type text, taken_down_at timestamptz, days_left integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select c.id, c.item_type, c.taken_down_at, greatest(0, ceil(extract(epoch from (c.delete_after - now())) / 86400)::int)
    from public.takedown_copies c order by c.taken_down_at desc limit 200;
end $$;

create function public.takedown_copy_get(p_id bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.takedown_copies;
begin
  perform public.require_seat();
  perform public.clean_reason(p_reason, 10, 300);
  select * into c from public.takedown_copies where id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'takedown_copy_viewed', 'takedown_copies:' || p_id);
  return jsonb_build_object('id', c.id, 'item_type', c.item_type, 'copy', c.copy, 'taken_down_at', c.taken_down_at,
                            'delete_after', c.delete_after);
end $$;

-- Nightly, service role. Returns how many copies were deleted.
create function public.takedown_purge(p_at timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from public.takedown_copies where delete_after <= p_at;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.takedown_purge(timestamptz) from public, anon, authenticated;
grant execute on function public.takedown_purge(timestamptz) to service_role;

-- ---------- outside complaints (O-62) ----------
create table public.outside_complaints (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  about text not null check (char_length(about) between 10 and 1000),
  url text check (char_length(url) <= 300),
  reply_to text check (char_length(reply_to) <= 120),
  status text not null default 'open' check (status in ('open', 'escalated', 'closed')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  note text check (char_length(note) <= 500)
);
alter table public.outside_complaints enable row level security;
revoke all on public.outside_complaints from public, anon, authenticated;

-- Open to anyone. At most 20 an hour in total, like the contact form, so the form cannot be used to flood the Operator.
create function public.submit_outside_complaint(p_about text, p_url text, p_reply_to text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a text := btrim(coalesce(p_about, ''));
begin
  if char_length(a) not between 10 and 1000 then
    raise exception 'tell us a little more, up to 1000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_url, '')) > 300 or char_length(coalesce(p_reply_to, '')) > 120 then
    raise exception 'that is too long' using errcode = '22023';
  end if;
  if (select count(*) from public.outside_complaints where created_at > now() - interval '1 hour') >= 20 then
    raise exception 'contact_rate_limited' using errcode = 'P0001';
  end if;
  insert into public.outside_complaints (about, url, reply_to)
    values (a, nullif(btrim(p_url), ''), nullif(btrim(p_reply_to), ''));
end $$;

create function public.outside_complaints_list()
returns table (id bigint, about text, url text, reply_to text, status text, age_hours integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select c.id, c.about, c.url, c.reply_to, c.status, (extract(epoch from (now() - c.created_at)) / 3600)::int
    from public.outside_complaints c order by (c.status = 'open') desc, c.created_at limit 200;
end $$;

create function public.outside_complaint_close(p_id bigint, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  update public.outside_complaints
    set status = 'closed', handled_by = auth.uid(), handled_at = now(), note = public.clean_reason(p_note, 5, 500)
    where id = p_id and status = 'open';
  if not found then
    raise exception 'no such open complaint' using errcode = '22023';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'outside_complaint_closed', 'outside_complaints:' || p_id);
end $$;

create function public.outside_complaint_escalate(p_id bigint, p_level integer) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  c public.outside_complaints;
  v_id bigint;
begin
  perform public.require_seat();
  if p_level is null or p_level not between 1 and 3 then
    raise exception 'level must be 1, 2 or 3' using errcode = '22023';
  end if;
  select * into c from public.outside_complaints where id = p_id and status = 'open' for update;
  if not found then
    raise exception 'no such open complaint' using errcode = '22023';
  end if;
  insert into public.incidents (level, source, ref, content_copy, opened_by)
    values (p_level, 'outside', 'outside_complaint:' || p_id, left(c.about || coalesce(E'\n' || c.url, ''), 4000), auth.uid())
    returning id into v_id;
  perform public.incident_log(v_id, 'opened', 'Opened from an outside complaint.');
  update public.outside_complaints set status = 'escalated', handled_by = auth.uid(), handled_at = now() where id = p_id;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'outside_complaint_escalated', 'incidents:' || v_id);
  return v_id;
end $$;

-- ---------- reports over 48 hours (O-63) ----------
create function public.reports_over_48h()
returns table (id uuid, item_type text, category text, must_escalate boolean, status text, age_hours integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select r.id, r.item_type, r.category, public.report_must_escalate(r.category), r.status::text,
      (extract(epoch from (now() - r.created_at)) / 3600)::int
    from public.reports r where r.status in ('open', 'in_review') and r.created_at < now() - interval '48 hours'
    order by r.created_at limit 200;
end $$;

-- ---------- the escalations list now also shows unanswered outside complaints ----------
create or replace function public.escalations_list()
returns table (source text, id text, level smallint, age_hours integer, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query
    select s.source, s.id, s.level, (extract(epoch from (now() - s.at)) / 3600)::int, s.status from (
      select i.source, i.id::text as id, i.level, i.opened_at as at, 'incident'::text as status
        from public.incidents i where i.status = 'open'
      union all
      select 'review_item', r.id::text, null::smallint, r.escalated_at, 'unleveled'
        from public.review_items r where r.state = 'pending_review' and r.escalated_at is not null
      union all
      select 'outside_complaint', c.id::text, null::smallint, c.created_at, 'unleveled'
        from public.outside_complaints c where c.status = 'open'
    ) s order by coalesce(s.level, 0) desc, s.at;
end $$;

revoke all on function public.takedown_request(text, uuid, text) from public, anon;
revoke all on function public.takedown_pending() from public, anon;
revoke all on function public.takedown_cancel(bigint) from public, anon;
revoke all on function public.takedown_confirm(bigint) from public, anon;
revoke all on function public.takedown_copies_list() from public, anon;
revoke all on function public.takedown_copy_get(bigint, text) from public, anon;
revoke all on function public.outside_complaints_list() from public, anon;
revoke all on function public.outside_complaint_close(bigint, text) from public, anon;
revoke all on function public.outside_complaint_escalate(bigint, integer) from public, anon;
revoke all on function public.reports_over_48h() from public, anon;
revoke all on function public.submit_outside_complaint(text, text, text) from public;
grant execute on function public.takedown_request(text, uuid, text) to authenticated;
grant execute on function public.takedown_pending() to authenticated;
grant execute on function public.takedown_cancel(bigint) to authenticated;
grant execute on function public.takedown_confirm(bigint) to authenticated;
grant execute on function public.takedown_copies_list() to authenticated;
grant execute on function public.takedown_copy_get(bigint, text) to authenticated;
grant execute on function public.outside_complaints_list() to authenticated;
grant execute on function public.outside_complaint_close(bigint, text) to authenticated;
grant execute on function public.outside_complaint_escalate(bigint, integer) to authenticated;
grant execute on function public.reports_over_48h() to authenticated;
grant execute on function public.submit_outside_complaint(text, text, text) to anon, authenticated;
