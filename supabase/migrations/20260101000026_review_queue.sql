-- T-040: review-queue engine (PRD 5.4). One queue for six content types: motion, dossier,
-- resource, blog_post, photo, recap. Clients can only read the queue. Writing goes through
-- two functions, so the rules live in one place:
--   submit_for_review(type, id)  the author (or, for a recap, the chair or council) sends an item in
--   review_decide(item, decision, reason)  a council member approves, asks for changes or rejects
-- Nobody decides their own item, council and operator included. The author is read from the
-- content row at submit time, never from what the caller says. Every action goes to audit_log
-- as "type:id" only (no text, no names).
-- States here use their own text column, so the content_status enum is left alone:
-- "changes requested" puts the content back to draft so the author can edit it.

alter table public.resources
  add column submitted_by uuid references public.profiles (id) on delete set null,
  add column approved_by uuid references public.profiles (id) on delete set null;

create table public.review_items (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('motion', 'dossier', 'resource', 'blog_post', 'photo', 'recap')),
  item_id uuid not null,
  author_id uuid references public.profiles (id) on delete set null,
  state text not null default 'pending_review'
    check (state in ('pending_review', 'approved', 'changes_requested', 'rejected')),
  reason text check (char_length(reason) <= 500),
  reviewer_id uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.review_items enable row level security;
-- One open round per item. Earlier rounds stay as history.
create unique index review_items_one_open on public.review_items (item_type, item_id) where state = 'pending_review';
-- The council reads the queue oldest first.
create index review_items_queue_idx on public.review_items (state, submitted_at);
create index review_items_author_idx on public.review_items (author_id);

revoke all on public.review_items from public, anon, authenticated;
grant select on public.review_items to authenticated;
create policy review_items_read on public.review_items for select to authenticated
  using (public.me_active() and (author_id = auth.uid() or public.is_council()));

create function public.submit_for_review(p_type text, p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_author uuid;
  v_status text;
  v_found boolean := false;
  v_new uuid;
begin
  if p_type is null or p_type not in ('motion', 'dossier', 'resource', 'blog_post', 'photo', 'recap') then
    raise exception 'unknown content type' using errcode = '22023';
  end if;
  if uid is null or not public.me_active() or not (public.is_student() or public.is_mentor() or public.is_council()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_type = 'motion' then
    select submitted_by, status::text, true into v_author, v_status, v_found from public.motions where id = p_id;
  elsif p_type = 'dossier' then
    select author_id, status::text, true into v_author, v_status, v_found from public.dossiers where id = p_id;
  elsif p_type = 'resource' then
    select submitted_by, status::text, true into v_author, v_status, v_found from public.resources where id = p_id;
  elsif p_type = 'blog_post' then
    select author_id, status::text, true into v_author, v_status, v_found from public.blog_posts where id = p_id;
  elsif p_type = 'photo' then
    -- The item is the person's own profile photo.
    if p_id is distinct from uid then
      raise exception 'not your photo' using errcode = '42501';
    end if;
    select id, case when photo_url is null then 'none' else 'draft' end, true
      into v_author, v_status, v_found from public.profiles where id = p_id;
  else
    -- A debate recap: the chair or a council member sends it in.
    select coalesce(d.chair_id, uid), case when r.recap_md is null or btrim(r.recap_md) = '' then 'none'
        when r.published_at is not null then 'approved' else 'draft' end, true
      into v_author, v_status, v_found
      from public.results r join public.debates d on d.id = r.debate_id where r.debate_id = p_id;
    if v_found and v_author is distinct from uid and not public.is_council() then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    v_author := uid;
  end if;

  if not coalesce(v_found, false) then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  if v_author is distinct from uid then
    raise exception 'not your item' using errcode = '42501';
  end if;
  if v_status in ('none', 'approved', 'in_review', 'hidden') then
    raise exception 'this item cannot be sent for review now' using errcode = 'P0001';
  end if;
  if p_type = 'photo' and not exists (
    select 1 from public.families f
    where f.child_id = uid and f.revoked_at is null and f.consented_at is not null
      and f.consent_scope ->> 'photo' = 'true') then
    raise exception 'the parent has not turned photos on' using errcode = '42501';
  end if;
  if exists (select 1 from public.review_items where item_type = p_type and item_id = p_id and state = 'pending_review') then
    raise exception 'already waiting for review' using errcode = 'P0001';
  end if;

  insert into public.review_items (item_type, item_id, author_id) values (p_type, p_id, uid) returning id into v_new;

  if p_type = 'motion' then update public.motions set status = 'submitted' where id = p_id;
  elsif p_type = 'dossier' then update public.dossiers set status = 'submitted', updated_at = now() where id = p_id;
  elsif p_type = 'resource' then update public.resources set status = 'submitted' where id = p_id;
  elsif p_type = 'blog_post' then update public.blog_posts set status = 'submitted' where id = p_id;
  elsif p_type = 'photo' then update public.profiles set photo_approved = false where id = p_id;
  end if;

  insert into public.audit_log (actor, action, target) values (uid, 'review_submit', p_type || ':' || p_id);
  return v_new;
end $$;

create function public.review_decide(p_item uuid, p_decision text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.review_items;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_state text;
begin
  if uid is null or not public.me_active() or not public.is_council() then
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
  -- The rule: nobody decides their own item.
  if r.author_id is not distinct from uid then
    raise exception 'you cannot decide your own item' using errcode = '42501';
  end if;
  if r.state <> 'pending_review' then
    raise exception 'this item has already been decided' using errcode = 'P0001';
  end if;

  v_state := case p_decision when 'approve' then 'approved' when 'request_changes' then 'changes_requested' else 'rejected' end;
  update public.review_items
    set state = v_state, reason = v_reason, reviewer_id = uid, decided_at = now() where id = p_item;

  if p_decision = 'approve' then
    if r.item_type = 'motion' then update public.motions set status = 'approved', approved_by = uid where id = r.item_id;
    elsif r.item_type = 'dossier' then update public.dossiers set status = 'approved', approved_by = uid, updated_at = now() where id = r.item_id;
    elsif r.item_type = 'resource' then update public.resources set status = 'approved', approved_by = uid where id = r.item_id;
    elsif r.item_type = 'blog_post' then update public.blog_posts set status = 'approved', approved_by = uid, published_at = now() where id = r.item_id;
    elsif r.item_type = 'photo' then update public.profiles set photo_approved = true where id = r.item_id;
    else update public.results set published_at = now() where debate_id = r.item_id;
    end if;
  else
    -- Back to the author: draft to edit again, or rejected.
    if r.item_type = 'motion' then update public.motions set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'dossier' then update public.dossiers set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'resource' then update public.resources set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'blog_post' then update public.blog_posts set status = case when p_decision = 'reject' then 'rejected' else 'draft' end::public.content_status where id = r.item_id;
    elsif r.item_type = 'photo' then update public.profiles set photo_approved = false where id = r.item_id;
    end if;
  end if;

  insert into public.audit_log (actor, action, target) values (uid, 'review_' || p_decision, r.item_type || ':' || r.item_id);
end $$;

revoke all on function public.submit_for_review(text, uuid) from public, anon;
revoke all on function public.review_decide(uuid, text, text) from public, anon;
grant execute on function public.submit_for_review(text, uuid) to authenticated;
grant execute on function public.review_decide(uuid, text, text) to authenticated;
