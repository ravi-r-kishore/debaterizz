-- T-042c: blocked-domain list and evidence link rules (PRD 5.3 "Evidence rules", PRD section 4).
--   * the council keeps the list: it can add, only the operator can remove (OPERATOR-CONSOLE O-83)
--   * a dossier body cannot link to a blocked domain or any subdomain of one
--   * a link cannot carry a user name or password (https://user:pw@host, or the user@host trick)
-- The server never visits a link. These checks only read the text.
-- The list starts empty on purpose: the council decides what goes on it. T-064 and T-101 reuse the table.

create table public.blocked_domains (
  domain text primary key check (domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now()
);
alter table public.blocked_domains enable row level security;

revoke all on public.blocked_domains from anon, authenticated;
grant select on public.blocked_domains to authenticated;
grant insert (domain, added_by) on public.blocked_domains to authenticated;
grant delete on public.blocked_domains to authenticated;

create policy blocked_domains_read on public.blocked_domains for select to authenticated
  using (public.me_active());
create policy blocked_domains_add on public.blocked_domains for insert to authenticated
  with check (public.is_council() and added_by = auth.uid());
create policy blocked_domains_remove on public.blocked_domains for delete to authenticated
  using (public.is_operator());

alter table public.dossiers
  add constraint dossiers_body_no_credentials check (body_md !~ '\]\(https://[^/)\s]*@');

create function public.dossier_blocked_links() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1
    from regexp_matches(new.body_md, '\]\(https://([^/)\s:?#]+)', 'g') as m(h)
    join public.blocked_domains b
      on lower(m.h[1]) = b.domain or lower(m.h[1]) like '%.' || b.domain
  ) then
    raise exception 'a link goes to a blocked website' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger dossiers_blocked_links before insert or update of body_md on public.dossiers
  for each row execute function public.dossier_blocked_links();
