-- T-093d: Serious concerns (OPERATOR-CONSOLE O-70 to O-76). Data side; screens follow.
--  incidents / incident_events     the restricted case file: content copy, timeline, outcome. Operator and Deputy only.
--  incident_open / _list / _get / _add_event / _set_level / _close   (all need a seat holder with the authenticator app)
--  escalations_list()              urgent first: open incidents and items the council escalated
--  council_call_operator()         the council's "Call the Operator": notice + queued email to BOTH adults, opens a level 3 record
--  contact_sheet / contact_sheet_set   Childline 1098, school contact, police, district child protection, lawyer
--  maintenance_on / maintenance_set    one switch: every page "back soon", everyone but the two adults is signed out
-- The audit log holds ids and kinds only, never the content. Incident text lives only in the closed tables below.
-- Breach templates are in docs/runbooks/DATA-BREACH.md (drafts, to be checked by the lawyer: H-19).

alter table public.staff_notices drop constraint staff_notices_kind_check;
alter table public.staff_notices add constraint staff_notices_kind_check
  check (kind in ('overdue_review', 'escalated_review', 'escalated_report', 'stale_hide', 'operator_away',
                  'request_ack_late', 'request_due_soon', 'urgent_call'));
alter table public.staff_mail_queue drop constraint staff_mail_queue_template_check;
alter table public.staff_mail_queue add constraint staff_mail_queue_template_check check (template in
  ('account_locked', 'account_unlocked', 'account_removed', 'account_deleted', 'account_restored', 'email_change_notice',
   'request_acknowledged', 'data_corrected', 'consent_withdrawn', 'urgent_alert'));

create table public.incidents (
  id bigint generated always as identity primary key,
  level smallint not null check (level between 1 and 3),
  source text not null check (source in ('manual', 'review_item', 'report', 'outside', 'council_call')),
  ref text check (char_length(ref) <= 100),
  content_copy text not null default '' check (char_length(content_copy) <= 4000),
  status text not null default 'open' check (status in ('open', 'closed')),
  opened_by uuid references public.profiles (id) on delete set null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  outcome text check (char_length(outcome) <= 500),
  review_note text check (char_length(review_note) <= 500)
);
alter table public.incidents enable row level security;
revoke all on public.incidents from public, anon, authenticated;
create index incidents_open_idx on public.incidents (status, level desc, opened_at);

create table public.incident_events (
  id bigint generated always as identity primary key,
  incident_id bigint not null references public.incidents (id) on delete cascade,
  at timestamptz not null default now(),
  actor uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('opened', 'note', 'parent_told', 'school_told', 'police_told', 'childline',
    'item_hidden', 'level_changed', 'closed')),
  note text check (char_length(note) <= 500)
);
alter table public.incident_events enable row level security;
revoke all on public.incident_events from public, anon, authenticated;
create index incident_events_idx on public.incident_events (incident_id, at);
create function public.incident_events_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'incident timeline entries cannot be changed' using errcode = '42501';
end $$;
create trigger incident_events_no_edit before update or delete on public.incident_events
  for each row execute function public.incident_events_append_only();

create function public.incident_log(p_incident bigint, p_kind text, p_note text) returns void
language sql security definer set search_path = '' as $$
  insert into public.incident_events (incident_id, actor, kind, note) values (p_incident, auth.uid(), p_kind, p_note)
$$;
revoke all on function public.incident_log(bigint, text, text) from public, anon, authenticated;

create function public.incident_open(p_source text, p_ref text, p_level integer, p_copy text, p_note text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_copy text;
begin
  perform public.require_seat();
  if p_source not in ('manual', 'review_item', 'report', 'outside') then
    raise exception 'unknown source' using errcode = '22023';
  end if;
  if p_level is null or p_level not between 1 and 3 then
    raise exception 'level must be 1, 2 or 3' using errcode = '22023';
  end if;
  v_copy := public.clean_reason(p_copy, 1, 4000);
  insert into public.incidents (level, source, ref, content_copy, opened_by)
    values (p_level, p_source, left(p_ref, 100), v_copy, auth.uid()) returning id into v_id;
  perform public.incident_log(v_id, 'opened', left(btrim(coalesce(p_note, '')), 500));
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'incident_opened', 'incidents:' || v_id::text);
  return v_id;
end $$;

create function public.incident_list()
returns table (id bigint, level smallint, source text, status text, opened_at timestamptz, age_hours integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select i.id, i.level, i.source, i.status, i.opened_at,
      (extract(epoch from (now() - i.opened_at)) / 3600)::int
    from public.incidents i order by (i.status = 'open') desc, i.level desc, i.opened_at limit 200;
end $$;

create function public.incident_get(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  i public.incidents;
begin
  perform public.require_seat();
  select * into i from public.incidents where id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'incident_viewed', 'incidents:' || p_id::text);
  return jsonb_build_object(
    'id', i.id, 'level', i.level, 'source', i.source, 'ref', i.ref, 'status', i.status,
    'content_copy', i.content_copy, 'opened_at', i.opened_at, 'closed_at', i.closed_at,
    'outcome', i.outcome, 'review_note', i.review_note,
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'note', e.note,
        'by', (select p.display_name from public.profiles p where p.id = e.actor)) order by e.at, e.id)
      from public.incident_events e where e.incident_id = i.id), '[]'::jsonb));
end $$;

create function public.incident_add_event(p_id bigint, p_kind text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.incidents;
begin
  perform public.require_seat();
  if p_kind not in ('note', 'parent_told', 'school_told', 'police_told', 'childline', 'item_hidden') then
    raise exception 'unknown entry kind' using errcode = '22023';
  end if;
  select * into i from public.incidents where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if i.status = 'closed' then
    raise exception 'this record is closed' using errcode = 'P0001';
  end if;
  perform public.incident_log(p_id, p_kind, public.clean_reason(p_note, 1, 500));
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'incident_entry', 'incidents:' || p_id::text);
end $$;

create function public.incident_set_level(p_id bigint, p_level integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.incidents;
begin
  perform public.require_seat();
  if p_level is null or p_level not between 1 and 3 then
    raise exception 'level must be 1, 2 or 3' using errcode = '22023';
  end if;
  select * into i from public.incidents where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if i.status = 'closed' then
    raise exception 'this record is closed' using errcode = 'P0001';
  end if;
  update public.incidents set level = p_level where id = p_id;
  perform public.incident_log(p_id, 'level_changed', 'Level ' || i.level || ' to ' || p_level);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'incident_level', 'incidents:' || p_id::text);
end $$;

-- Level 3 cannot close without the short "what happened, what changed" note (OPERATOR-CONSOLE section 7, step 6).
create function public.incident_close(p_id bigint, p_outcome text, p_review_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.incidents;
  v_out text;
  v_rev text;
begin
  perform public.require_seat();
  select * into i from public.incidents where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if i.status = 'closed' then
    raise exception 'already closed' using errcode = 'P0001';
  end if;
  v_out := public.clean_reason(p_outcome, 10, 500);
  if i.level = 3 or coalesce(btrim(p_review_note), '') <> '' then
    v_rev := public.clean_reason(p_review_note, 10, 500);
  end if;
  update public.incidents set status = 'closed', closed_at = now(), outcome = v_out, review_note = v_rev where id = p_id;
  perform public.incident_log(p_id, 'closed', v_out);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'incident_closed', 'incidents:' || p_id::text);
end $$;

-- ---------- escalations list (O-70): urgent first ----------
create function public.escalations_list()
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
    ) s order by coalesce(s.level, 0) desc, s.at;
end $$;

-- ---------- Call the Operator (O-73) ----------
-- No text travels with the alert: no names, no content. Both adults get it even if one is away.
create function public.council_call_operator() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'council area needs the authenticator app' using errcode = '42501';
  end if;
  if exists (select 1 from public.incidents where source = 'council_call' and opened_by = auth.uid()
             and opened_at > now() - interval '5 minutes') then
    raise exception 'the Operator and Deputy were already alerted a moment ago' using errcode = 'P0001';
  end if;
  insert into public.incidents (level, source, opened_by) values (3, 'council_call', auth.uid()) returning id into v_id;
  perform public.incident_log(v_id, 'opened', 'A council member pressed Call the Operator.');
  insert into public.staff_notices (to_profile, kind, ref, body)
    select s.profile_id, 'urgent_call', v_id::text, 'Urgent: a council member needs you now. Open Serious concerns.'
    from public.staff_seats s join public.profiles p on p.id = s.profile_id and p.status = 'active';
  insert into public.staff_mail_queue (to_user, template)
    select s.profile_id, 'urgent_alert'
    from public.staff_seats s join public.profiles p on p.id = s.profile_id and p.status = 'active';
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'council_call', 'incidents:' || v_id::text);
  return v_id;
end $$;

-- ---------- contact sheet (O-72) ----------
create table public.contact_entries (
  kind text primary key check (kind in ('childline', 'school', 'police', 'district_child_protection', 'lawyer', 'grievance')),
  label text not null check (char_length(label) <= 60),
  value text not null default '' check (char_length(value) <= 120),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.contact_entries enable row level security;
revoke all on public.contact_entries from public, anon, authenticated;
-- 1098 is the national child helpline. Everything else is filled in by the Operator (HUMAN-TODO H-18).
insert into public.contact_entries (kind, label, value) values
  ('childline', 'Childline (national child helpline)', '1098'),
  ('school', 'School safeguarding contact', ''),
  ('police', 'Local police', ''),
  ('district_child_protection', 'District child protection unit', ''),
  ('lawyer', 'Lawyer', ''),
  ('grievance', 'Grievance contact', '');

create function public.contact_sheet() returns table (kind text, label text, value text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select c.kind, c.label, c.value, c.updated_at from public.contact_entries c order by c.kind;
end $$;

create function public.contact_sheet_set(p_kind text, p_label text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := btrim(coalesce(p_value, ''));
  l text := btrim(coalesce(p_label, ''));
begin
  perform public.require_seat();
  if char_length(l) not between 1 and 60 then
    raise exception 'give a label of up to 60 characters' using errcode = '22023';
  end if;
  if v <> '' and v !~ '^[0-9+ ()-]{3,25}$' and v !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' then
    raise exception 'enter a phone number or an email address' using errcode = '22023';
  end if;
  update public.contact_entries set label = l, value = v, updated_by = auth.uid(), updated_at = now() where kind = p_kind;
  if not found then
    raise exception 'unknown contact kind' using errcode = '22023';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'contact_sheet_edit', 'contact:' || p_kind);
end $$;

-- ---------- maintenance switch (O-75) ----------
-- No seeded row: a missing 'maintenance.on' setting means off.

create function public.maintenance_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.settings where key = 'maintenance.on'), false)
$$;

-- While the switch is on, everyone except the Operator and Deputy is treated as not active, so every
-- policy that asks me_active() refuses them even if their token is still valid.
create or replace function public.me_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active'
    and (p.role = 'operator' or not public.maintenance_on()))
$$;

create table public.maintenance_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references public.profiles (id) on delete set null,
  turned_on boolean not null,
  reason text not null
);
alter table public.maintenance_log enable row level security;
revoke all on public.maintenance_log from public, anon, authenticated;

create function public.maintenance_set(p_on boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  insert into public.settings (key, value, updated_by) values ('maintenance.on', to_jsonb(p_on), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  insert into public.maintenance_log (actor, turned_on, reason) values (auth.uid(), p_on, r);
  insert into public.audit_log (actor, action, target)
    values (auth.uid(), case when p_on then 'maintenance_on' else 'maintenance_off' end, null);
  if p_on then
    delete from auth.sessions s where not exists (
      select 1 from public.profiles p where p.id = s.user_id and p.role = 'operator');
  end if;
end $$;

revoke all on function public.incident_open(text, text, integer, text, text) from public, anon;
revoke all on function public.incident_list() from public, anon;
revoke all on function public.incident_get(bigint) from public, anon;
revoke all on function public.incident_add_event(bigint, text, text) from public, anon;
revoke all on function public.incident_set_level(bigint, integer) from public, anon;
revoke all on function public.incident_close(bigint, text, text) from public, anon;
revoke all on function public.escalations_list() from public, anon;
revoke all on function public.council_call_operator() from public, anon;
revoke all on function public.contact_sheet() from public, anon;
revoke all on function public.contact_sheet_set(text, text, text) from public, anon;
revoke all on function public.maintenance_set(boolean, text) from public, anon;
grant execute on function public.incident_open(text, text, integer, text, text) to authenticated;
grant execute on function public.incident_list() to authenticated;
grant execute on function public.incident_get(bigint) to authenticated;
grant execute on function public.incident_add_event(bigint, text, text) to authenticated;
grant execute on function public.incident_set_level(bigint, integer) to authenticated;
grant execute on function public.incident_close(bigint, text, text) to authenticated;
grant execute on function public.escalations_list() to authenticated;
grant execute on function public.council_call_operator() to authenticated;
grant execute on function public.contact_sheet() to authenticated;
grant execute on function public.contact_sheet_set(text, text, text) to authenticated;
grant execute on function public.maintenance_set(boolean, text) to authenticated;
grant execute on function public.maintenance_on() to anon, authenticated;
