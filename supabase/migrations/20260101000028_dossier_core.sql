-- T-042: dossier builder core (PRD 5.3). Rules that must hold whatever the browser sends:
--   * body limits: 40,000 characters (about 4,000 words), at most 20 links, links are https only
--   * at most 10 drafts per author
--   * the Faculty Verified badge is set only through set_faculty_verified(), by a mentor or council
--     member who is not the author, on an approved dossier. Nobody can write the column directly.
-- Drafts stay private through the existing dossiers_read policy (author, council; mentors see
-- only submitted, in-review and approved).

alter table public.dossiers
  add constraint dossiers_body_len check (char_length(body_md) <= 40000),
  add constraint dossiers_body_links check (regexp_count(body_md, '\]\(') <= 20),
  add constraint dossiers_body_https_only check (body_md !~ '\]\((?!https://)');

create function public.dossier_draft_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'draft' and new.author_id is not null
     and (tg_op = 'INSERT' or old.status is distinct from 'draft') then
    if (select count(*) from public.dossiers d where d.author_id = new.author_id and d.status = 'draft') >= 10 then
      raise exception 'you can have up to 10 drafts' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger dossiers_draft_cap before insert or update of status on public.dossiers
  for each row execute function public.dossier_draft_cap();

create function public.set_faculty_verified(p_dossier uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d record;
begin
  if uid is null or not public.me_active() or not (public.is_mentor() or public.is_council()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select author_id, status::text as status into d from public.dossiers where id = p_dossier;
  if not found then
    raise exception 'dossier not found' using errcode = 'P0002';
  end if;
  if d.author_id is not distinct from uid then
    raise exception 'not your own dossier to verify' using errcode = '42501';
  end if;
  if d.status <> 'approved' then
    raise exception 'only approved dossiers can be verified' using errcode = 'P0001';
  end if;
  update public.dossiers set faculty_verified_by = case when p_on then uid else null end where id = p_dossier;
  insert into public.audit_log (actor, action, target)
  values (uid, 'dossier.faculty_verified', p_dossier::text || case when p_on then ':on' else ':off' end);
end $$;

revoke all on function public.set_faculty_verified(uuid, boolean) from public, anon;
grant execute on function public.set_faculty_verified(uuid, boolean) to authenticated;
