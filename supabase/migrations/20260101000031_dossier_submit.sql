-- T-042d: submit and My dossiers (PRD 5.3).
--   * review_queue_position(item): "you are number N", only for the caller's own item.
--   * dossiers.replaces_id: editing an approved dossier makes a new draft that points at it.
--     The old one stays approved (live) until the new one is approved, and only then steps aside
--     (status hidden). Changes requested or rejected leaves the old one untouched.

create function public.review_queue_position(p_item uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.review_items;
begin
  select * into r from public.review_items where id = p_item;
  if not found or r.author_id is distinct from auth.uid() then
    raise exception 'not your item' using errcode = '42501';
  end if;
  if r.state <> 'pending_review' then
    return null;
  end if;
  return (select count(*)::int + 1 from public.review_items q
    where q.state = 'pending_review' and q.submitted_at < r.submitted_at);
end $$;
revoke all on function public.review_queue_position(uuid) from public, anon;
grant execute on function public.review_queue_position(uuid) to authenticated;

alter table public.dossiers add column replaces_id uuid references public.dossiers (id) on delete set null;
create index dossiers_replaces_idx on public.dossiers (replaces_id) where replaces_id is not null;
grant insert (replaces_id) on public.dossiers to authenticated;

-- You can only replace your own approved dossier.
create function public.dossier_replaces_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.replaces_id is not null and not exists (
    select 1 from public.dossiers o
    where o.id = new.replaces_id and o.author_id = new.author_id and o.status = 'approved') then
    raise exception 'you can only replace your own approved dossier' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger dossiers_replaces_check before insert on public.dossiers
  for each row execute function public.dossier_replaces_check();

-- When the replacement is approved, the old version steps aside.
create function public.dossier_retire_replaced() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.replaces_id is not null and new.status = 'approved' and old.status is distinct from 'approved' then
    update public.dossiers set status = 'hidden', updated_at = now()
      where id = new.replaces_id and status = 'approved';
  end if;
  return new;
end $$;
create trigger dossiers_retire_replaced after update of status on public.dossiers
  for each row execute function public.dossier_retire_replaced();
