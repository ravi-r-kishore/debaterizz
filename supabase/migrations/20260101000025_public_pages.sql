-- T-031: public totals for the home page, and a rate limit on the contact form.

-- Aggregate counts only. No names, no per-person data (PRD 13.1).
create or replace function public.public_totals()
returns table (debates_held bigint, dossiers_published bigint)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from public.debates where status = 'finished'),
    (select count(*) from public.dossiers where status = 'approved');
$$;
revoke all on function public.public_totals() from public;
grant execute on function public.public_totals() to anon, authenticated;

-- Contact form rate limit: at most 20 messages an hour in total. The form is public,
-- so this stops a flood from filling the free database.
create or replace function public.contact_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 hour') >= 20 then
    raise exception 'contact_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger contact_messages_rate_limit before insert on public.contact_messages
  for each row execute function public.contact_rate_limit();
