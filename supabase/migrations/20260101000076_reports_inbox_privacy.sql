-- UX review (safety): council members are students, so the inbox no longer tells them who made a report.
-- Only the Operator or Deputy (with the authenticator app) sees the reporter's name.
-- The inbox also lists open and in-review reports before closed ones, oldest first within each group.
create or replace function public.reports_inbox(p_status text)
returns table (id uuid, item_type text, category text, must_escalate boolean, status text, age_hours integer,
               item_text text, reporter_name text, created_at timestamptz, escalated boolean, note_count integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_operator boolean := public.is_operator_mfa();
begin
  if auth.uid() is null or not (public.council_can_view() or v_operator) then
    raise exception 'only the council can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.item_type, r.category, public.report_must_escalate(r.category), r.status::text,
           (extract(epoch from (now() - r.created_at)) / 3600)::int,
           public.report_item_text(r.item_type, r.item_id),
           case when v_operator
             then (select p.display_name from public.profiles p where p.id = r.reporter_id)
             else null end,
           r.created_at,
           exists (select 1 from public.report_actions a where a.report_id = r.id and a.action = 'escalate'),
           (select count(*)::int from public.report_notes n where n.report_id = r.id)
    from public.reports r
    where p_status is null or r.status::text = p_status
    order by (r.status::text in ('open', 'in_review')) desc, r.created_at asc
    limit 200;
end $$;
