-- T-046c: review extras (COUNCIL-CONSOLE C-24 to C-27).
--   review_comment_add / review_comments_for_item   section comments on a dossier (council)
--   my_dossier_feedback(dossier)                    the author reads them; no reviewer is named
--   review_fix_typos(item, new_body)                "Fix typos": a small council edit, saved as a
--                                                   new version marked council_edit
--   dossier_undo_council_edit(dossier)              the author takes the council edit back
--   review_escalate(item, note)                     "I'm not sure": locks the item against the
--                                                   council until an Operator or Deputy decides
-- A council edit is bounded (a few characters and words) so it cannot rewrite the author's case.
-- Nobody reviews, comments on or edits their own item. Notices carry no text and no names.

alter table public.review_items
  add column escalated_at timestamptz,
  add column escalated_by uuid references public.profiles (id) on delete set null,
  add column escalation_note text check (char_length(escalation_note) <= 500);

alter table public.staff_notices drop constraint staff_notices_kind_check;
alter table public.staff_notices add constraint staff_notices_kind_check
  check (kind in ('overdue_review', 'escalated_review'));

create table public.review_comments (
  id bigint generated always as identity primary key,
  review_item uuid not null references public.review_items (id) on delete cascade,
  reviewer_id uuid references public.profiles (id) on delete set null,
  section text not null check (char_length(section) between 1 and 80),
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.review_comments enable row level security;
revoke all on public.review_comments from public, anon, authenticated;
create index review_comments_item_idx on public.review_comments (review_item);

-- The snapshot trigger: a council edit made through review_fix_typos writes its own version, so
-- the trigger stands aside (flag is local to the transaction). Otherwise "council_edit" is used
-- only when a council member really changed the text, so approving does not look like an edit.
create or replace function public.dossier_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_at timestamptz;
  last_v integer;
  last_body text;
begin
  if coalesce(current_setting('app.skip_dossier_snapshot', true), '') = 'on' then
    return new;
  end if;
  select v.version, v.at, v.body_md into last_v, last_at, last_body
    from public.dossier_versions v where v.dossier_id = new.id order by v.version desc limit 1;
  if tg_op = 'INSERT'
     or last_v is null
     or (old.status is distinct from new.status)
     or (old.body_md is distinct from new.body_md and last_at < now() - interval '5 minutes') then
    insert into public.dossier_versions (dossier_id, version, body_md, edited_by, kind)
    values (new.id, coalesce(last_v, 0) + 1, new.body_md, auth.uid(),
            case when public.is_council() and new.author_id is distinct from auth.uid()
                      and new.body_md is distinct from last_body then 'council_edit' else 'author' end);
  end if;
  return new;
end $$;

-- Shared guard for the council actions on one pending item. Returns the item row.
create function public.review_item_for_council(p_item uuid, p_type text)
returns public.review_items
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'only the council can do this' using errcode = '42501';
  end if;
  select * into r from public.review_items where id = p_item for update;
  if not found then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if p_type is not null and r.item_type <> p_type then
    raise exception 'this works on a % only', p_type using errcode = '22023';
  end if;
  if r.author_id is not distinct from uid then
    raise exception 'you cannot do this on your own item' using errcode = '42501';
  end if;
  if r.state <> 'pending_review' then
    raise exception 'this item has already been decided' using errcode = 'P0001';
  end if;
  if r.escalated_at is not null and not public.is_operator() then
    raise exception 'this item is with the operator' using errcode = '42501';
  end if;
  if r.claimed_until > now() and r.claimed_by is distinct from uid then
    raise exception 'someone else is reviewing this' using errcode = 'P0001';
  end if;
  return r;
end $$;
revoke all on function public.review_item_for_council(uuid, text) from public, anon, authenticated;

create function public.review_comment_add(p_item uuid, p_section text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.review_items;
  v_section text := nullif(btrim(coalesce(p_section, '')), '');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  r := public.review_item_for_council(p_item, 'dossier');
  if v_section is null or char_length(v_section) > 80 or v_body is null or char_length(v_body) > 300 then
    raise exception 'a comment needs a section and 1 to 300 characters' using errcode = '22023';
  end if;
  insert into public.review_comments (review_item, reviewer_id, section, body)
    values (p_item, auth.uid(), v_section, v_body);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'review_comment', 'dossier:' || r.item_id);
end $$;

create function public.review_comments_for_item(p_item uuid)
returns table (id bigint, section text, body text, created_at timestamptz, is_mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'only the council can read comments' using errcode = '42501';
  end if;
  return query select c.id, c.section, c.body, c.created_at, c.reviewer_id is not distinct from auth.uid()
    from public.review_comments c where c.review_item = p_item order by c.created_at, c.id limit 100;
end $$;

-- The author's view: kind wording is the UI's job; the data carries no reviewer.
create function public.my_dossier_feedback(p_dossier uuid)
returns table (section text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query select c.section, c.body, c.created_at
    from public.review_comments c
    join public.review_items q on q.id = c.review_item
    join public.dossiers d on d.id = q.item_id and q.item_type = 'dossier'
    where d.id = p_dossier and d.author_id = auth.uid()
    order by c.created_at desc, c.id desc limit 50;
end $$;

create function public.review_fix_typos(p_item uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
  d public.dossiers;
  v_last public.dossier_versions;
  v_words_old int;
  v_words_new int;
begin
  r := public.review_item_for_council(p_item, 'dossier');
  select * into d from public.dossiers where id = r.item_id for update;
  if not found then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if p_body is null or p_body = d.body_md then
    raise exception 'nothing to change' using errcode = '22023';
  end if;
  -- Spelling and formatting only: small change in length and in word count.
  v_words_old := coalesce(array_length(regexp_split_to_array(btrim(d.body_md), '\s+'), 1), 0);
  v_words_new := coalesce(array_length(regexp_split_to_array(btrim(p_body), '\s+'), 1), 0);
  if abs(char_length(p_body) - char_length(d.body_md)) > greatest(20, char_length(d.body_md) / 20)
     or abs(v_words_new - v_words_old) > 3 then
    raise exception 'this is more than a typo fix; ask for changes instead' using errcode = '22023';
  end if;

  perform set_config('app.skip_dossier_snapshot', 'on', true);
  select * into v_last from public.dossier_versions where dossier_id = d.id order by version desc limit 1;
  -- Keep the author's exact text as a version first, so the undo has something to go back to.
  if v_last.version is null or v_last.body_md is distinct from d.body_md then
    insert into public.dossier_versions (dossier_id, version, body_md, edited_by, kind)
      values (d.id, coalesce(v_last.version, 0) + 1, d.body_md, d.author_id, 'author');
    v_last.version := coalesce(v_last.version, 0) + 1;
  end if;
  insert into public.dossier_versions (dossier_id, version, body_md, edited_by, kind)
    values (d.id, v_last.version + 1, p_body, uid, 'council_edit');
  update public.dossiers set body_md = p_body, updated_at = now() where id = d.id;
  perform set_config('app.skip_dossier_snapshot', 'off', true);

  insert into public.audit_log (actor, action, target) values (uid, 'review_fix_typos', 'dossier:' || d.id);
end $$;

create function public.dossier_undo_council_edit(p_dossier uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d public.dossiers;
  v_last public.dossier_versions;
  v_prev public.dossier_versions;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.dossiers where id = p_dossier for update;
  if not found or d.author_id is distinct from uid then
    raise exception 'not your dossier' using errcode = '42501';
  end if;
  if d.status::text not in ('draft', 'submitted') then
    raise exception 'this dossier can no longer be changed here' using errcode = 'P0001';
  end if;
  select * into v_last from public.dossier_versions where dossier_id = d.id order by version desc limit 1;
  if v_last.version is null or v_last.kind <> 'council_edit' or v_last.body_md is distinct from d.body_md then
    raise exception 'there is no council edit to undo' using errcode = 'P0001';
  end if;
  select * into v_prev from public.dossier_versions
    where dossier_id = d.id and version < v_last.version order by version desc limit 1;
  if v_prev.version is null then
    raise exception 'there is no council edit to undo' using errcode = 'P0001';
  end if;

  perform set_config('app.skip_dossier_snapshot', 'on', true);
  insert into public.dossier_versions (dossier_id, version, body_md, edited_by, kind)
    values (d.id, v_last.version + 1, v_prev.body_md, uid, 'author');
  update public.dossiers set body_md = v_prev.body_md, updated_at = now() where id = d.id;
  perform set_config('app.skip_dossier_snapshot', 'off', true);

  insert into public.audit_log (actor, action, target) values (uid, 'dossier_undo_council_edit', 'dossier:' || d.id);
end $$;

create function public.review_escalate(p_item uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  r := public.review_item_for_council(p_item, null);
  if v_note is null or char_length(v_note) > 500 then
    raise exception 'a note of 1 to 500 characters is needed' using errcode = '22023';
  end if;
  if r.escalated_at is not null then
    raise exception 'already escalated' using errcode = 'P0001';
  end if;
  update public.review_items
    set escalated_at = now(), escalated_by = uid, escalation_note = v_note,
        claimed_by = null, claimed_until = null
    where id = p_item;
  insert into public.staff_notices (to_profile, kind, ref, body)
    select o.id, 'escalated_review', p_item::text, 'A council member escalated an item for your decision.'
    from public.profiles o where o.role = 'operator' and o.status = 'active'
    on conflict (to_profile, kind, ref) do nothing;
  insert into public.audit_log (actor, action, target) values (uid, 'review_escalate', r.item_type || ':' || r.item_id);
end $$;

-- review_decide and review_claim: an escalated item is for the operator or deputy only.
create or replace function public.review_decide(p_item uuid, p_decision text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_state text;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'only the council can decide' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve', 'request_changes', 'reject') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'the reason is too long' using errcode = '22023';
  end if;
  if p_decision <> 'approve' and v_reason is null then
    raise exception 'a reason is needed' using errcode = '22023';
  end if;

  select * into r from public.review_items where id = p_item for update;
  if not found then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if r.author_id is not distinct from uid then
    raise exception 'you cannot decide your own item' using errcode = '42501';
  end if;
  if r.state <> 'pending_review' then
    raise exception 'this item has already been decided' using errcode = 'P0001';
  end if;
  if r.escalated_at is not null and not public.is_operator() then
    raise exception 'this item is with the operator' using errcode = '42501';
  end if;
  if r.claimed_until > now() and r.claimed_by is distinct from uid then
    raise exception 'someone else is reviewing this' using errcode = 'P0001';
  end if;

  v_state := case p_decision when 'approve' then 'approved' when 'request_changes' then 'changes_requested' else 'rejected' end;
  update public.review_items
    set state = v_state, reason = v_reason, reviewer_id = uid, decided_at = now(),
        claimed_by = null, claimed_until = null
    where id = p_item;

  if p_decision = 'approve' then
    if r.item_type = 'motion' then update public.motions set status = 'approved', approved_by = uid where id = r.item_id;
    elsif r.item_type = 'dossier' then update public.dossiers set status = 'approved', approved_by = uid, updated_at = now() where id = r.item_id;
    elsif r.item_type = 'resource' then update public.resources set status = 'approved', approved_by = uid where id = r.item_id;
    elsif r.item_type = 'blog_post' then update public.blog_posts set status = 'approved', approved_by = uid, published_at = now() where id = r.item_id;
    elsif r.item_type = 'photo' then update public.profiles set photo_approved = true where id = r.item_id;
    else update public.results set published_at = now() where debate_id = r.item_id;
    end if;
  else
    if r.item_type = 'motion' then update public.motions set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'dossier' then update public.dossiers set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'resource' then update public.resources set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'blog_post' then update public.blog_posts set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'photo' then update public.profiles set photo_approved = false where id = r.item_id;
    end if;
  end if;

  insert into public.audit_log (actor, action, target) values (uid, 'review_' || p_decision, r.item_type || ':' || r.item_id);
end $$;

create or replace function public.review_claim(p_item uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_until timestamptz := now() + interval '30 minutes';
begin
  perform public.review_item_for_council(p_item, null);
  update public.review_items set claimed_by = auth.uid(), claimed_until = v_until where id = p_item;
  return v_until;
end $$;

-- The queue now says which items are escalated.
drop function public.review_queue(text, text);
create function public.review_queue(p_type text, p_search text)
returns table (id uuid, item_type text, title text, submitted_at timestamptz, age_hours integer,
               is_own boolean, claimed_by_other boolean, claimed_by_me boolean, escalated boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if uid is null or not public.council_can_view() then
    raise exception 'only the council can see the queue' using errcode = '42501';
  end if;
  if p_type is not null and p_type not in ('motion', 'dossier', 'resource', 'blog_post', 'photo', 'recap') then
    raise exception 'unknown content type' using errcode = '22023';
  end if;
  if v_search is not null then
    v_search := replace(replace(replace(left(v_search, 100), '\', '\\'), '%', '\%'), '_', '\_');
  end if;
  return query
    select q.id, q.item_type, t.title, q.submitted_at,
           (extract(epoch from (now() - q.submitted_at)) / 3600)::int,
           q.author_id is not distinct from uid,
           coalesce(q.claimed_until > now(), false) and q.claimed_by is distinct from uid,
           coalesce(q.claimed_until > now(), false) and q.claimed_by is not distinct from uid,
           q.escalated_at is not null
    from public.review_items q
    cross join lateral (select public.review_title(q.item_type, q.item_id) as title) t
    where q.state = 'pending_review'
      and (p_type is null or q.item_type = p_type)
      and (v_search is null or coalesce(t.title, '') ilike '%' || v_search || '%' escape '\')
    order by q.submitted_at asc
    limit 200;
end $$;

revoke all on function public.review_comment_add(uuid, text, text) from public, anon;
revoke all on function public.review_comments_for_item(uuid) from public, anon;
revoke all on function public.my_dossier_feedback(uuid) from public, anon;
revoke all on function public.review_fix_typos(uuid, text) from public, anon;
revoke all on function public.dossier_undo_council_edit(uuid) from public, anon;
revoke all on function public.review_escalate(uuid, text) from public, anon;
revoke all on function public.review_queue(text, text) from public, anon;
grant execute on function public.review_comment_add(uuid, text, text) to authenticated;
grant execute on function public.review_comments_for_item(uuid) to authenticated;
grant execute on function public.my_dossier_feedback(uuid) to authenticated;
grant execute on function public.review_fix_typos(uuid, text) to authenticated;
grant execute on function public.dossier_undo_council_edit(uuid) to authenticated;
grant execute on function public.review_escalate(uuid, text) to authenticated;
grant execute on function public.review_queue(text, text) to authenticated;
