-- T-042b: drafts and versions (PRD 5.3, "Never lose work").
--   * dossiers get side and level columns (the editor's "I am writing for" and level choices)
--   * dossier_versions keeps history. Rows are written only by a trigger, never by the browser.
--     Autosave fires every few seconds, so a draft gets a new version at most every 5 minutes,
--     and always when the status changes.
--   * versions can be read by whoever can read the dossier itself.

alter table public.dossiers
  add column side text not null default 'both' check (side in ('proposition', 'opposition', 'both')),
  add column level text not null default 'junior' check (level in ('junior', 'senior'));
grant insert (side, level) on public.dossiers to authenticated;
grant update (side, level) on public.dossiers to authenticated;

create table public.dossier_versions (
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  version integer not null,
  body_md text not null,
  edited_by uuid references public.profiles (id) on delete set null,
  kind text not null default 'author' check (kind in ('author', 'council_edit')),
  at timestamptz not null default now(),
  primary key (dossier_id, version)
);
alter table public.dossier_versions enable row level security;

-- Reading follows the dossier: the subquery runs under the caller's own dossiers policy.
create policy dossier_versions_read on public.dossier_versions for select to authenticated
  using (exists (select 1 from public.dossiers d where d.id = dossier_id));
-- Supabase grants new tables to the API roles by default; take back everything but reading.
revoke all on public.dossier_versions from anon, authenticated;
grant select on public.dossier_versions to authenticated;

create function public.dossier_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_at timestamptz;
  last_v integer;
begin
  select max(v.version), max(v.at) into last_v, last_at from public.dossier_versions v where v.dossier_id = new.id;
  if tg_op = 'INSERT'
     or last_v is null
     or (old.status is distinct from new.status)
     or (old.body_md is distinct from new.body_md and last_at < now() - interval '5 minutes') then
    insert into public.dossier_versions (dossier_id, version, body_md, edited_by, kind)
    values (new.id, coalesce(last_v, 0) + 1, new.body_md, auth.uid(),
            case when public.is_council() and new.author_id is distinct from auth.uid() then 'council_edit' else 'author' end);
  end if;
  return new;
end $$;
create trigger dossiers_snapshot after insert or update of body_md, status on public.dossiers
  for each row execute function public.dossier_snapshot();
