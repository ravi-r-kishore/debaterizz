-- T-101: every change to a setting, and every blocked domain added or removed, is written to the audit log
-- (COUNCIL-CONSOLE C-100). The row names the setting, never its value or any person's details.
-- settings_history (T-093f) keeps the old and new value; audit_log is the one place the Operator searches.

create function public.settings_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'setting_change', coalesce(new.key, old.key));
  return coalesce(new, old);
end $$;
create trigger settings_audit after insert or update or delete on public.settings
  for each row execute function public.settings_audit();

create function public.blocked_domains_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor, action, target)
    values (auth.uid(), case tg_op when 'INSERT' then 'domain_add' else 'domain_remove' end, 'blocked_domains');
  return coalesce(new, old);
end $$;
create trigger blocked_domains_audit after insert or delete on public.blocked_domains
  for each row execute function public.blocked_domains_audit();

revoke all on function public.settings_audit(), public.blocked_domains_audit() from public, anon, authenticated;
