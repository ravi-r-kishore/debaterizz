-- T-143b: XP for signing up to a debate, an approved motion and an approved dossier (PRD engagement).
-- Amounts come from the council settings xp_signup, xp_motion, xp_dossier. Students only, once per item.
-- Sign-up XP uses the existing debate_id column; motion and dossier XP use the new item_id column.

alter table public.xp_events add column item_id uuid;
create unique index xp_events_once_per_item on public.xp_events (user_id, kind, item_id) where item_id is not null;

create function public.xp_award_item(p_user uuid, p_kind text, p_setting text, p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  if not exists (select 1 from public.profiles where id = p_user and role = 'student') then return; end if;
  insert into public.xp_events (user_id, kind, points, item_id)
    values (p_user, p_kind, public.xp_setting(p_setting), p_item)
    on conflict do nothing;
end $$;

create function public.xp_on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id and role = 'student') then
    insert into public.xp_events (user_id, kind, points, debate_id)
      values (new.user_id, 'signup', public.xp_setting('xp_signup'), new.debate_id)
      on conflict do nothing;
  end if;
  return new;
end $$;

create function public.xp_on_motion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' then
    perform public.xp_award_item(new.submitted_by, 'motion', 'xp_motion', new.id);
  end if;
  return new;
end $$;

create function public.xp_on_dossier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' then
    perform public.xp_award_item(new.author_id, 'dossier', 'xp_dossier', new.id);
  end if;
  return new;
end $$;

create trigger xp_signup_trg after insert on public.signups
  for each row execute function public.xp_on_signup();
create trigger xp_motion_trg after insert or update of status on public.motions
  for each row execute function public.xp_on_motion();
create trigger xp_dossier_trg after insert or update of status on public.dossiers
  for each row execute function public.xp_on_dossier();

revoke all on function public.xp_award_item(uuid, text, text, uuid), public.xp_on_signup(),
  public.xp_on_motion(), public.xp_on_dossier() from public, anon, authenticated;
