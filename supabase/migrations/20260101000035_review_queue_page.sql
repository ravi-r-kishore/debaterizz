-- T-046: the council queue page (COUNCIL-CONSOLE section 3).
--   review_queue(type, search)  pending items, oldest first, council only
--   review_preview(item)        title and body of the item as the author wrote it
--   review_claim / review_release  "I'm reviewing this", a 30-minute lock that lapses by itself
--   review_undo(item)           the approver takes an approval back within 2 minutes
-- review_decide now refuses when someone else holds a live claim.
-- Guards use council_can_view / council_can_act, defined in migration 36 (authenticator app and
-- first-login steps). plpgsql binds them at run time, so the order of the two files is safe.
-- No author names are returned: reviewers judge the content, and "is_own" is all they need.

alter table public.review_items
  add column claimed_by uuid references public.profiles (id) on delete set null,
  add column claimed_until timestamptz;

create function public.review_title(p_type text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case p_type
    when 'motion' then (select text from public.motions where id = p_id)
    when 'dossier' then (select m.text from public.dossiers d join public.motions m on m.id = d.motion_id where d.id = p_id)
    when 'resource' then (select title from public.resources where id = p_id)
    when 'blog_post' then (select title from public.blog_posts where id = p_id)
    when 'photo' then 'Profile photo'
    else 'Debate recap'
  end
$$;
revoke all on function public.review_title(text, uuid) from public, anon, authenticated;

create function public.review_queue(p_type text, p_search text)
returns table (id uuid, item_type text, title text, submitted_at timestamptz, age_hours integer,
               is_own boolean, claimed_by_other boolean, claimed_by_me boolean)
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
           coalesce(q.claimed_until > now(), false) and q.claimed_by is not distinct from uid
    from public.review_items q
    cross join lateral (select public.review_title(q.item_type, q.item_id) as title) t
    where q.state = 'pending_review'
      and (p_type is null or q.item_type = p_type)
      and (v_search is null or coalesce(t.title, '') ilike '%' || v_search || '%' escape '\')
    order by q.submitted_at asc
    limit 200;
end $$;

create function public.review_preview(p_item uuid)
returns table (item_type text, title text, body text, link text)
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
begin
  if uid is null or not public.council_can_view() then
    raise exception 'only the council can preview' using errcode = '42501';
  end if;
  select * into r from public.review_items where review_items.id = p_item;
  if not found then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if r.item_type = 'motion' then
    return query select r.item_type, m.text, concat_ws(E'\n\n', m.context, m.why_good), null::text
      from public.motions m where m.id = r.item_id;
  elsif r.item_type = 'dossier' then
    return query select r.item_type, m.text, d.body_md, null::text
      from public.dossiers d join public.motions m on m.id = d.motion_id where d.id = r.item_id;
  elsif r.item_type = 'resource' then
    return query select r.item_type, x.title, coalesce(x.description, ''), x.url
      from public.resources x where x.id = r.item_id;
  elsif r.item_type = 'blog_post' then
    return query select r.item_type, b.title, b.body_md, null::text
      from public.blog_posts b where b.id = r.item_id;
  elsif r.item_type = 'photo' then
    -- The photo itself is shown by the photo task; no name or detail here.
    return query select r.item_type, 'Profile photo'::text, ''::text, null::text;
  else
    return query select r.item_type, 'Debate recap'::text, coalesce(x.recap_md, ''), null::text
      from public.results x where x.debate_id = r.item_id;
  end if;
end $$;

create function public.review_claim(p_item uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
  v_until timestamptz := now() + interval '30 minutes';
begin
  if uid is null or not public.council_can_act() then
    raise exception 'only the council can claim' using errcode = '42501';
  end if;
  select * into r from public.review_items where id = p_item for update;
  if not found then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if r.author_id is not distinct from uid then
    raise exception 'you cannot review your own item' using errcode = '42501';
  end if;
  if r.state <> 'pending_review' then
    raise exception 'this item has already been decided' using errcode = 'P0001';
  end if;
  if r.claimed_until > now() and r.claimed_by is distinct from uid then
    raise exception 'someone else is reviewing this' using errcode = 'P0001';
  end if;
  update public.review_items set claimed_by = uid, claimed_until = v_until where id = p_item;
  return v_until;
end $$;

create function public.review_release(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_act() then
    raise exception 'only the council can release' using errcode = '42501';
  end if;
  update public.review_items set claimed_by = null, claimed_until = null
    where id = p_item and claimed_by = auth.uid();
end $$;

-- review_decide: as in T-040, plus the claim check, and the claim is cleared on a decision.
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

-- The approver takes an approval back within 2 minutes. Only approvals; nothing else is undone.
create function public.review_undo(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'only the council can undo' using errcode = '42501';
  end if;
  select * into r from public.review_items where id = p_item for update;
  if not found then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if r.reviewer_id is distinct from uid then
    raise exception 'only the person who approved can undo' using errcode = '42501';
  end if;
  if r.state <> 'approved' or r.decided_at is null or r.decided_at < now() - interval '2 minutes' then
    raise exception 'the undo time has passed' using errcode = 'P0001';
  end if;

  update public.review_items
    set state = 'pending_review', reason = null, reviewer_id = null, decided_at = null
    where id = p_item;

  if r.item_type = 'motion' then update public.motions set status = 'submitted', approved_by = null where id = r.item_id;
  elsif r.item_type = 'dossier' then
    update public.dossiers set status = 'submitted', approved_by = null, updated_at = now() where id = r.item_id;
    -- Bring back the older version that the approval had set aside.
    update public.dossiers o set status = 'approved', updated_at = now()
      where o.status = 'hidden' and o.updated_at >= r.decided_at
        and o.id = (select replaces_id from public.dossiers where id = r.item_id);
  elsif r.item_type = 'resource' then update public.resources set status = 'submitted', approved_by = null where id = r.item_id;
  elsif r.item_type = 'blog_post' then update public.blog_posts set status = 'submitted', approved_by = null, published_at = null where id = r.item_id;
  elsif r.item_type = 'photo' then update public.profiles set photo_approved = false where id = r.item_id;
  else update public.results set published_at = null where debate_id = r.item_id;
  end if;

  insert into public.audit_log (actor, action, target) values (uid, 'review_undo', r.item_type || ':' || r.item_id);
end $$;

revoke all on function public.review_queue(text, text) from public, anon;
revoke all on function public.review_preview(uuid) from public, anon;
revoke all on function public.review_claim(uuid) from public, anon;
revoke all on function public.review_release(uuid) from public, anon;
revoke all on function public.review_undo(uuid) from public, anon;
grant execute on function public.review_queue(text, text) to authenticated;
grant execute on function public.review_preview(uuid) to authenticated;
grant execute on function public.review_claim(uuid) to authenticated;
grant execute on function public.review_release(uuid) to authenticated;
grant execute on function public.review_undo(uuid) to authenticated;
