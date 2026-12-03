-- T-093f: Settings editor, versioned legal text, re-consent, filter removals (OPERATOR-CONSOLE O-80 to O-83). Data side.
--  setting_catalog, settings_history   every operator setting with its allowed range; every change is logged by a trigger
--  operator_settings_list / operator_set_setting / settings_history_list   (seat holder with the authenticator app)
--  legal_documents                      privacy, conduct, parent_consent, council_handbook: versioned, published rows never change
--  legal_draft_save / legal_discard_draft / legal_publish   the drafting adult can never publish; the other adult does
--  legal_current(kind) (public) / legal_versions / legal_get / legal_diff
--  reconsent_pending / reconsent_overview / reconsent_enforce(at)
--      Publishing a material new parent_consent version (version 2 or later) flags every family that consented before it.
--      Parents see "Please review" (reconsent_pending). Children stay usable for consent.grace_days (default 14, CONFIRM),
--      then reconsent_enforce (nightly, service role) locks the child. When the parent saves consent again the lock lifts.
--  operator_filter_list / operator_filter_remove   removing a filtered word or blocked domain is the Operator's (council only adds)
-- No legal wording is written here. Documents stay empty until a human drafts them (CLAUDE.md rule 8, HUMAN-TODO H-8).

alter table public.staff_mail_queue drop constraint staff_mail_queue_template_check;
alter table public.staff_mail_queue add constraint staff_mail_queue_template_check check (template in
  ('account_locked', 'account_unlocked', 'account_removed', 'account_deleted', 'account_restored', 'email_change_notice',
   'request_acknowledged', 'data_corrected', 'consent_withdrawn', 'urgent_alert', 'consent_review'));

-- ---------- settings catalog and history ----------
create table public.setting_catalog (
  key text primary key,
  label text not null,
  min_val integer not null,
  max_val integer not null,
  default_val integer not null check (default_val between min_val and max_val)
);
alter table public.setting_catalog enable row level security;
revoke all on public.setting_catalog from public, anon, authenticated;
insert into public.setting_catalog (key, label, min_val, max_val, default_val) values
  ('chat.max_per_minute', 'Chat messages one person can send per minute', 1, 60, 10),
  ('chat.max_links_per_user', 'Links one person can share in a debate', 0, 20, 5),
  ('chat.slow_mode_seconds', 'Chat slow mode in seconds', 0, 60, 5),
  ('poi.max_per_debate', 'Points of information in one debate', 1, 50, 10),
  ('poi.min_gap_seconds', 'Seconds between points of information', 0, 300, 20),
  ('poll.batch_seconds', 'Seconds between poll refreshes', 1, 60, 5),
  ('reports.autohide_after', 'Different reporters needed to hide an item (never below 2)', 2, 10, 2),
  ('removal.days', 'Days a removed account is kept before deletion', 7, 90, 30),
  ('requests.due_days', 'Days to complete a data request', 7, 90, 30),
  ('takedown.days', 'Days a taken-down item is kept in the restricted copy', 0, 365, 90),
  ('retention.chat_days', 'Days chat is kept', 7, 365, 90),
  ('retention.inactive_months', 'Months of no sign-in before a warning', 3, 60, 12),
  ('retention.warning_days', 'Days between the warning and the deletion', 7, 90, 30),
  ('consent.grace_days', 'Days children keep access after the consent text changes in a way that matters', 0, 90, 14);

create table public.settings_history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  key text not null,
  old_value jsonb,
  new_value jsonb,
  changed_by uuid references public.profiles (id) on delete set null,
  reason text check (char_length(reason) <= 300)
);
alter table public.settings_history enable row level security;
revoke all on public.settings_history from public, anon, authenticated;
create index settings_history_key_idx on public.settings_history (key, at desc);
create function public.settings_history_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'settings history cannot be changed' using errcode = '42501';
end $$;
create trigger settings_history_no_edit before update or delete on public.settings_history
  for each row execute function public.settings_history_append_only();

create function public.settings_log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.settings_history (key, old_value, new_value, changed_by, reason)
    values (coalesce(new.key, old.key), case when tg_op <> 'INSERT' then old.value end,
            case when tg_op <> 'DELETE' then new.value end, auth.uid(), nullif(current_setting('app.setting_reason', true), ''));
  return coalesce(new, old);
end $$;
create trigger settings_log_change after insert or update or delete on public.settings
  for each row execute function public.settings_log_change();

create function public.operator_settings_list()
returns table (key text, label text, value jsonb, default_val integer, min_val integer, max_val integer, owner text,
               changed_by_name text, changed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query
    select c.key, c.label, coalesce(s.value, to_jsonb(c.default_val)), c.default_val, c.min_val, c.max_val, c.owner,
           (select p.display_name from public.profiles p where p.id = s.updated_by), s.updated_at
    from (select k.key, k.label, k.min_val, k.max_val, k.default_val, 'operator'::text as owner from public.setting_catalog k
          union all
          select b.key, b.label, b.min_val, b.max_val, b.default_val, 'council'::text from public.council_setting_bounds b) c
    left join public.settings s on s.key = c.key
    order by c.key;
end $$;

create function public.operator_set_setting(p_key text, p_value jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text;
  lo integer;
  hi integer;
  v integer;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 5, 300);
  select min_val, max_val into lo, hi from (
    select k.key, k.min_val, k.max_val from public.setting_catalog k
    union all select b.key, b.min_val, b.max_val from public.council_setting_bounds b) c where c.key = p_key limit 1;
  if not found then
    raise exception 'this setting cannot be changed here' using errcode = '22023';
  end if;
  if p_value is null or jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}') !~ '^-?[0-9]{1,6}$' then
    raise exception 'the value must be a whole number' using errcode = '22023';
  end if;
  v := (p_value #>> '{}')::int;
  if v < lo or v > hi or (p_key in ('chat_slow_mode_seconds', 'chat.slow_mode_seconds') and v between 1 and 4) then
    raise exception 'the value is outside the allowed limits' using errcode = '22023';
  end if;
  perform set_config('app.setting_reason', r, true);
  insert into public.settings (key, value, updated_by) values (p_key, to_jsonb(v), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform set_config('app.setting_reason', '', true);
end $$;

create function public.settings_history_list(p_key text, p_limit integer default 50)
returns table (at timestamptz, key text, old_value jsonb, new_value jsonb, changed_by_name text, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select h.at, h.key, h.old_value, h.new_value, (select p.display_name from public.profiles p where p.id = h.changed_by), h.reason
    from public.settings_history h where p_key is null or h.key = p_key order by h.at desc, h.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- ---------- legal documents ----------
create table public.legal_documents (
  kind text not null check (kind in ('privacy', 'conduct', 'parent_consent', 'council_handbook')),
  version integer not null check (version >= 1),
  body text not null check (char_length(body) between 1 and 60000),
  material boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  drafted_by uuid references public.profiles (id) on delete set null,
  drafted_at timestamptz not null default now(),
  published_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  reconsent_due_at timestamptz,
  primary key (kind, version)
);
alter table public.legal_documents enable row level security;
revoke all on public.legal_documents from public, anon, authenticated;
create unique index legal_one_draft on public.legal_documents (kind) where status = 'draft';

-- A published version is never edited or deleted. Only a draft can change, and only into published.
create function public.legal_published_is_final() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then
      raise exception 'a published version cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status = 'published' then
    raise exception 'a published version cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger legal_final before update or delete on public.legal_documents
  for each row execute function public.legal_published_is_final();

create function public.legal_draft_save(p_kind text, p_body text, p_material boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  b text := btrim(coalesce(p_body, ''));
  v integer;
  mat boolean := coalesce(p_material, false) and p_kind = 'parent_consent';
begin
  perform public.require_seat();
  if p_kind not in ('privacy', 'conduct', 'parent_consent', 'council_handbook') then
    raise exception 'unknown document' using errcode = '22023';
  end if;
  if char_length(b) not between 1 and 60000 then
    raise exception 'the text must be 1 to 60000 characters' using errcode = '22023';
  end if;
  select version into v from public.legal_documents where kind = p_kind and status = 'draft' for update;
  if found then
    -- Whoever saves last is the drafter, so the other adult is the one who can publish.
    update public.legal_documents set body = b, material = mat, drafted_by = auth.uid(), drafted_at = now()
      where kind = p_kind and version = v;
  else
    select coalesce(max(version), 0) + 1 into v from public.legal_documents where kind = p_kind;
    insert into public.legal_documents (kind, version, body, material, drafted_by) values (p_kind, v, b, mat, auth.uid());
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'legal_draft_saved', 'legal:' || p_kind || ':' || v);
  return v;
end $$;

create function public.legal_discard_draft(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  delete from public.legal_documents where kind = p_kind and status = 'draft';
  if not found then
    raise exception 'there is no draft' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'legal_draft_discarded', 'legal:' || p_kind);
end $$;

create function public.legal_publish(p_kind text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  d public.legal_documents;
  grace integer := coalesce((select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::int end
                               from public.settings s where s.key = 'consent.grace_days'), 14);
  flagged boolean;
begin
  perform public.require_seat();
  select * into d from public.legal_documents where kind = p_kind and status = 'draft' for update;
  if not found then
    raise exception 'there is no draft to publish' using errcode = 'P0002';
  end if;
  if d.drafted_by is not distinct from auth.uid() then
    raise exception 'the other adult must publish this' using errcode = '42501';
  end if;
  -- Version 1 is the first text anyone sees, so nobody has anything to review.
  flagged := d.material and d.version > 1;
  update public.legal_documents
    set status = 'published', published_by = auth.uid(), published_at = now(),
        reconsent_due_at = case when flagged then now() + make_interval(days => grace) end
    where kind = p_kind and version = d.version;
  if flagged then
    insert into public.staff_mail_queue (to_user, template)
      select distinct f.parent_id, 'consent_review' from public.families f
      where f.consented_at is not null and f.revoked_at is null and f.consented_at < now();
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'legal_published', 'legal:' || p_kind || ':' || d.version);
  return d.version;
end $$;

-- Public: the page shows the newest published text, or nothing yet.
create function public.legal_current(p_kind text) returns table (version integer, body text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.version, l.body, l.published_at from public.legal_documents l
  where l.kind = p_kind and l.status = 'published' order by l.version desc limit 1
$$;

create function public.legal_versions(p_kind text)
returns table (version integer, status text, material boolean, drafted_at timestamptz, published_at timestamptz, mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select l.version, l.status, l.material, l.drafted_at, l.published_at, l.drafted_by = auth.uid()
    from public.legal_documents l where l.kind = p_kind order by l.version desc;
end $$;

create function public.legal_get(p_kind text, p_version integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.legal_documents;
begin
  perform public.require_seat();
  select * into l from public.legal_documents where kind = p_kind and version = p_version;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object('kind', l.kind, 'version', l.version, 'body', l.body, 'status', l.status,
                            'material', l.material, 'published_at', l.published_at);
end $$;

-- Line by line: a line in the new text that is not in the old one is added; a line only in the old one is removed.
create function public.legal_diff(p_kind text, p_from integer, p_to integer)
returns table (change text, line_no integer, line text)
language plpgsql stable security definer set search_path = '' as $$
declare
  a text;
  b text;
begin
  perform public.require_seat();
  select body into a from public.legal_documents where kind = p_kind and version = p_from;
  select body into b from public.legal_documents where kind = p_kind and version = p_to;
  if a is null or b is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  return query
    select x.change, x.n::int, x.line from (
      select case when o.line is null then 'added' else 'same' end as change, n.n, n.line
        from regexp_split_to_table(b, E'\n') with ordinality as n(line, n)
        left join (select distinct t.line from regexp_split_to_table(a, E'\n') as t(line)) o on o.line = n.line
      union all
      select 'removed', ol.n, ol.line
        from regexp_split_to_table(a, E'\n') with ordinality as ol(line, n)
        where not exists (select 1 from regexp_split_to_table(b, E'\n') as t(line) where t.line = ol.line)
    ) x order by case x.change when 'removed' then 0 else 1 end, x.n;
end $$;

-- ---------- re-consent ----------
-- The material version that families must have consented after (latest published, version 2 or later).
create function public.reconsent_material() returns table (published_at timestamptz, due_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.published_at, l.reconsent_due_at from public.legal_documents l
  where l.kind = 'parent_consent' and l.status = 'published' and l.material and l.version > 1
  order by l.version desc limit 1
$$;
revoke all on function public.reconsent_material() from public, anon, authenticated;

create function public.reconsent_pending()
returns table (child_id uuid, child_name text, due_at timestamptz, days_left integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  m record;
begin
  if auth.uid() is null or not public.is_parent() then
    raise exception 'parents only' using errcode = '42501';
  end if;
  select * into m from public.reconsent_material();
  if m.published_at is null then
    return;
  end if;
  return query select f.child_id, c.display_name, m.due_at, greatest(0, ceil(extract(epoch from (m.due_at - now())) / 86400)::int)
    from public.families f join public.profiles c on c.id = f.child_id
    where f.parent_id = auth.uid() and f.consented_at is not null and f.consented_at < m.published_at and f.revoked_at is null;
end $$;

create function public.reconsent_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m record;
begin
  perform public.require_seat();
  select * into m from public.reconsent_material();
  if m.published_at is null then
    return jsonb_build_object('flagged', 0, 'locked', 0, 'due_at', null);
  end if;
  return jsonb_build_object(
    'flagged', (select count(*)::int from public.families f where f.consented_at is not null and f.revoked_at is null and f.consented_at < m.published_at),
    'locked', (select count(*)::int from public.account_locks l where l.reason = 'Parent has not reviewed the new consent text'),
    'due_at', m.due_at);
end $$;

create function public.reconsent_enforce(p_at timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  r record;
  n integer := 0;
begin
  select * into m from public.reconsent_material();
  if m.published_at is null or m.due_at > p_at then
    return 0;
  end if;
  for r in
    select f.child_id from public.families f join public.profiles c on c.id = f.child_id
    where c.role = 'student' and c.status = 'active' and f.consented_at is not null and f.revoked_at is null
      and f.consented_at < m.published_at
  loop
    update public.profiles set status = 'suspended' where id = r.child_id;
    insert into public.account_locks (profile_id, locked_by, reason)
      values (r.child_id, null, 'Parent has not reviewed the new consent text') on conflict (profile_id) do nothing;
    insert into public.account_events (subject, kind, actor, reason) values (r.child_id, 'locked', null, 'Consent text changed; parent has not reviewed it');
    perform public.queue_notice(r.child_id, 'account_locked');
    perform public.end_child_sessions(r.child_id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.reconsent_enforce(timestamptz) from public, anon, authenticated;
grant execute on function public.reconsent_enforce(timestamptz) to service_role;

-- When the parent saves consent again, the re-consent lock lifts (any other kind of lock stays).
create function public.reconsent_unlock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m record;
begin
  select * into m from public.reconsent_material();
  if m.published_at is not null and new.consented_at >= m.published_at and new.revoked_at is null then
    delete from public.account_locks where profile_id = new.child_id and reason = 'Parent has not reviewed the new consent text';
    if found then
      update public.profiles set status = 'active' where id = new.child_id and status = 'suspended';
      insert into public.account_events (subject, kind, actor, reason) values (new.child_id, 'unlocked', null, 'Parent reviewed the new consent text');
    end if;
  end if;
  return new;
end $$;
create trigger families_reconsent_unlock after update of consented_at on public.families
  for each row execute function public.reconsent_unlock();

-- ---------- filter removals (O-83) ----------
create function public.operator_filter_list() returns table (kind text, value text, added_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query
    select 'word'::text, w.word, w.added_at from public.word_filter w
    union all select 'domain', d.domain, d.added_at from public.blocked_domains d
    order by 1, 2;
end $$;

create function public.operator_filter_remove(p_kind text, p_value text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  perform public.clean_reason(p_reason, 5, 300);
  if p_kind = 'word' then
    delete from public.word_filter where word = p_value;
  elsif p_kind = 'domain' then
    delete from public.blocked_domains where domain = p_value;
  else
    raise exception 'unknown list' using errcode = '22023';
  end if;
  if not found then
    raise exception 'not on the list' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'filter_removed', p_kind || ':' || p_value);
end $$;

revoke all on function public.operator_settings_list() from public, anon;
revoke all on function public.operator_set_setting(text, jsonb, text) from public, anon;
revoke all on function public.settings_history_list(text, integer) from public, anon;
revoke all on function public.legal_draft_save(text, text, boolean) from public, anon;
revoke all on function public.legal_discard_draft(text) from public, anon;
revoke all on function public.legal_publish(text) from public, anon;
revoke all on function public.legal_current(text) from public;
revoke all on function public.legal_versions(text) from public, anon;
revoke all on function public.legal_get(text, integer) from public, anon;
revoke all on function public.legal_diff(text, integer, integer) from public, anon;
revoke all on function public.reconsent_pending() from public, anon;
revoke all on function public.reconsent_overview() from public, anon;
revoke all on function public.operator_filter_list() from public, anon;
revoke all on function public.operator_filter_remove(text, text, text) from public, anon;
grant execute on function public.operator_settings_list() to authenticated;
grant execute on function public.operator_set_setting(text, jsonb, text) to authenticated;
grant execute on function public.settings_history_list(text, integer) to authenticated;
grant execute on function public.legal_draft_save(text, text, boolean) to authenticated;
grant execute on function public.legal_discard_draft(text) to authenticated;
grant execute on function public.legal_publish(text) to authenticated;
grant execute on function public.legal_current(text) to anon, authenticated;
grant execute on function public.legal_versions(text) to authenticated;
grant execute on function public.legal_get(text, integer) to authenticated;
grant execute on function public.legal_diff(text, integer, integer) to authenticated;
grant execute on function public.reconsent_pending() to authenticated;
grant execute on function public.reconsent_overview() to authenticated;
grant execute on function public.operator_filter_list() to authenticated;
grant execute on function public.operator_filter_remove(text, text, text) to authenticated;
