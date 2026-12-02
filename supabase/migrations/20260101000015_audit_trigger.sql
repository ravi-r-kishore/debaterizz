-- T-015: audit trigger (PRD 10.2, 13). Every insert, update and delete made by a
-- council member or operator on a moderated table writes one row to audit_log.
-- The log stores who, what kind of change, and "table:id" only. No row contents,
-- so no personal data is copied into it.

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  row_data jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  if uid is null then
    return null;
  end if;
  if exists (
    select 1 from public.profiles p
    where p.id = uid and p.role in ('council', 'operator')
  ) then
    insert into public.audit_log (actor, action, target)
    values (
      uid,
      tg_op,
      tg_table_name || ':' || coalesce(row_data ->> 'id', row_data ->> 'key', row_data ->> 'debate_id', '')
    );
  end if;
  return null;
end;
$$;
revoke all on function public.audit_row_change() from public, anon, authenticated;

create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function public.audit_row_change();
create trigger audit_families after insert or update or delete on public.families
  for each row execute function public.audit_row_change();
create trigger audit_motions after insert or update or delete on public.motions
  for each row execute function public.audit_row_change();
create trigger audit_dossiers after insert or update or delete on public.dossiers
  for each row execute function public.audit_row_change();
create trigger audit_resources after insert or update or delete on public.resources
  for each row execute function public.audit_row_change();
create trigger audit_blog_posts after insert or update or delete on public.blog_posts
  for each row execute function public.audit_row_change();
create trigger audit_settings after insert or update or delete on public.settings
  for each row execute function public.audit_row_change();
create trigger audit_debates after insert or update or delete on public.debates
  for each row execute function public.audit_row_change();
create trigger audit_results after insert or update or delete on public.results
  for each row execute function public.audit_row_change();
create trigger audit_chat_messages after insert or update or delete on public.chat_messages
  for each row execute function public.audit_row_change();
create trigger audit_links after insert or update or delete on public.links
  for each row execute function public.audit_row_change();
create trigger audit_reports after insert or update or delete on public.reports
  for each row execute function public.audit_row_change();
create trigger audit_consents after insert or update or delete on public.consents
  for each row execute function public.audit_row_change();

-- Append-only: no one changes or removes a log row. Privileges are revoked and
-- triggers refuse the change even for the table owner.
revoke update, delete, truncate on public.audit_log from public, anon, authenticated;

create or replace function public.audit_log_block_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

create trigger audit_log_no_update_delete before update or delete on public.audit_log
  for each row execute function public.audit_log_block_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.audit_log_block_change();
