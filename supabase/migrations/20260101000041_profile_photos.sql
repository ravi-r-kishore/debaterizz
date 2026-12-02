-- T-047: profile photos (PRD 4.3). The only file upload in Phase 1.
-- Rules: the parent's photo consent must be on; JPEG or WebP only; the file lives in the person's own
-- folder of a private bucket; council approves before anyone else sees it; turning consent off hides it
-- at once. photo_url is no longer readable or writable by users directly: use the functions below.

-- 1. photo_url leaves the direct read and write grants (same pattern as debates.meet_link).
revoke update (photo_url) on public.profiles from authenticated;
revoke select on public.profiles from authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name <> 'photo_url';
  execute format('grant select (%s) on public.profiles to authenticated', cols);
end $$;

-- 2. Is the photo consent on for this child right now?
create function public.photo_consent_on(p_child uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.families f
    where f.child_id = p_child and f.revoked_at is null and f.consented_at is not null
      and f.consent_scope ->> 'photo' = 'true');
$$;

-- 3. Set or replace my photo. The file must already be in my folder; the path is checked here.
create function public.set_my_photo(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not public.me_active() or not (public.is_student() or public.is_mentor() or public.is_council()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not public.photo_consent_on(uid) then
    raise exception 'the parent has not turned photos on' using errcode = '42501';
  end if;
  if p_path is null or length(p_path) > 120
     or p_path !~ ('^' || uid::text || '/[A-Za-z0-9_-]{1,60}\.(jpg|jpeg|webp)$') then
    raise exception 'the photo must be a JPEG or WebP file in your own folder' using errcode = '22023';
  end if;
  update public.profiles set photo_url = p_path, photo_approved = false where id = uid;
  -- a replacement cancels any earlier request still waiting
  update public.review_items set state = 'rejected', reason = 'Replaced or removed by the student', decided_at = now()
    where item_type = 'photo' and item_id = uid and state = 'pending_review';
  insert into public.audit_log (actor, action, target) values (uid, 'photo_set', 'photo:' || uid);
end $$;

create function public.remove_my_photo() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.profiles set photo_url = null, photo_approved = false where id = uid;
  update public.review_items set state = 'rejected', reason = 'Replaced or removed by the student', decided_at = now()
    where item_type = 'photo' and item_id = uid and state = 'pending_review';
  insert into public.audit_log (actor, action, target) values (uid, 'photo_remove', 'photo:' || uid);
end $$;

-- 4. Who may see a photo path. Owner (while consent is on), their parent, council (to review),
-- everyone else only when approved and consent is on. Null means "show the built-in avatar".
create function public.get_photo_path(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_path text; v_ok boolean;
begin
  if uid is null then return null; end if;
  select photo_url, photo_approved into v_path, v_ok from public.profiles where id = p_id;
  if v_path is null then return null; end if;
  if public.is_parent_of(p_id) then return v_path; end if;
  if not public.photo_consent_on(p_id) then return null; end if;
  if p_id = uid then return v_path; end if;
  if public.council_can_view() then return v_path; end if;
  if v_ok and public.me_active() then return v_path; end if;
  return null;
end $$;

revoke all on function public.photo_consent_on(uuid) from public, anon, authenticated;
revoke all on function public.set_my_photo(text) from public, anon;
revoke all on function public.remove_my_photo() from public, anon;
revoke all on function public.get_photo_path(uuid) from public, anon;
grant execute on function public.set_my_photo(text), public.remove_my_photo(), public.get_photo_path(uuid) to authenticated;

-- 5. The private bucket. 512 KB, JPEG or WebP. The browser shrinks the picture to a small square first.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('profile-photos', 'profile-photos', false, 524288, array['image/jpeg', 'image/webp'])
    on conflict (id) do update set public = false, file_size_limit = 524288,
      allowed_mime_types = array['image/jpeg', 'image/webp'];

    -- write: own folder, consent on, JPEG or WebP name
    execute $p$create policy profile_photos_write on storage.objects for insert to authenticated
      with check (bucket_id = 'profile-photos'
        and (storage.foldername(name))[1] = auth.uid()::text
        and name ~* '\.(jpg|jpeg|webp)$'
        and public.photo_consent_on(auth.uid()))$p$;
    execute $p$create policy profile_photos_delete on storage.objects for delete to authenticated
      using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    -- read: only a path that get_photo_path would hand to this person
    execute $p$create policy profile_photos_read on storage.objects for select to authenticated
      using (bucket_id = 'profile-photos'
        and public.get_photo_path(((storage.foldername(name))[1])::uuid) = name)$p$;
  end if;
end $$;
