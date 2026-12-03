-- T-054: data side of the send-weekly-invite function (PRD 3.3, section 10, privacy).
-- Children have no email, so mail about a child goes to the parent. Only the service role (the Edge
-- Function) can list or record mail. A parent can unsubscribe from the weekly invite; role mail is a
-- service message and still goes out.

create table public.email_unsubscribes (
  parent_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.email_unsubscribes enable row level security;
revoke all on public.email_unsubscribes from public, anon, authenticated;

create table public.email_sends (
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('invite', 'role')),
  debate_id uuid not null references public.debates (id) on delete cascade,
  subject_id uuid not null references public.profiles (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (recipient_id, kind, debate_id, subject_id)
);
alter table public.email_sends enable row level security;
revoke all on public.email_sends from public, anon, authenticated;
create index email_sends_sent_idx on public.email_sends (sent_at);

create function public.unsubscribe_weekly_invite() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() or not public.is_parent() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.email_unsubscribes (parent_id) values (auth.uid()) on conflict do nothing;
end $$;

create function public.resubscribe_weekly_invite() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() or not public.is_parent() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.email_unsubscribes where parent_id = auth.uid();
end $$;

-- Mail that still needs sending. Debates in the next 7 days that are scheduled or open.
-- 'invite': one per parent (with live consent for an active child) per debate, skipping unsubscribed.
-- 'role': one per role holder; a child's mail goes to each parent with live consent, an adult's to themselves.
create function public.pending_mail(p_kind text, p_limit int)
returns table (recipient_id uuid, user_id uuid, email text, debate_id uuid, motion text,
               starts_at timestamptz, role_label text, subject_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if current_user <> 'service_role' and current_user <> 'postgres' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind not in ('invite', 'role') or p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'bad request' using errcode = '22023';
  end if;

  if p_kind = 'invite' then
    return query
    select distinct on (d.starts_at, d.id, pr.id)
           pr.id, pr.id, au.email::text, d.id, m.text, d.starts_at, null::text, null::text
    from public.debates d
    join public.motions m on m.id = d.motion_id
    cross join public.profiles pr
    join auth.users au on au.id = pr.id
    where d.status in ('scheduled', 'open') and d.starts_at > now() and d.starts_at <= now() + interval '7 days'
      and pr.role = 'parent' and pr.status = 'active' and au.email is not null
      and exists (select 1 from public.families f join public.profiles c on c.id = f.child_id
                  where f.parent_id = pr.id and f.revoked_at is null and f.consented_at is not null and c.status = 'active')
      and not exists (select 1 from public.email_unsubscribes u where u.parent_id = pr.id)
      and not exists (select 1 from public.email_sends s
                      where s.recipient_id = pr.id and s.kind = 'invite' and s.debate_id = d.id and s.subject_id = pr.id)
    order by d.starts_at, d.id, pr.id
    limit p_limit;
  else
    return query
    select rec.id, r.user_id, rec.email, d.id, m.text, d.starts_at, r.role, sp.display_name
    from public.debate_roles r
    join public.debates d on d.id = r.debate_id
    join public.motions m on m.id = d.motion_id
    join public.profiles sp on sp.id = r.user_id and sp.status = 'active'
    cross join lateral (
      select p.id, a.email::text as email
      from public.profiles p join auth.users a on a.id = p.id
      where a.email is not null and p.status = 'active'
        and ((sp.role = 'student' and p.role = 'parent' and exists (
                select 1 from public.families f
                where f.parent_id = p.id and f.child_id = sp.id and f.revoked_at is null and f.consented_at is not null))
          or (sp.role <> 'student' and p.id = sp.id))
    ) rec
    where d.status in ('scheduled', 'open') and d.starts_at > now() and d.starts_at <= now() + interval '7 days'
      and not exists (select 1 from public.email_sends s
                      where s.recipient_id = rec.id and s.kind = 'role' and s.debate_id = d.id and s.subject_id = r.user_id)
    order by d.starts_at, d.id, r.user_id, rec.id
    limit p_limit;
  end if;
end $$;

create function public.record_mail_sent(p_recipient uuid, p_kind text, p_debate uuid, p_subject uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if current_user <> 'service_role' and current_user <> 'postgres' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.email_sends (recipient_id, kind, debate_id, subject_id)
  values (p_recipient, p_kind, p_debate, coalesce(p_subject, p_recipient))
  on conflict do nothing;
end $$;

create function public.mail_sent_today() returns int
language plpgsql stable security definer set search_path = '' as $$
begin
  if current_user <> 'service_role' and current_user <> 'postgres' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (select count(*)::int from public.email_sends where sent_at > now() - interval '24 hours');
end $$;

revoke all on function public.pending_mail(text, int) from public, anon, authenticated;
revoke all on function public.record_mail_sent(uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.mail_sent_today() from public, anon, authenticated;
grant execute on function public.pending_mail(text, int), public.record_mail_sent(uuid, text, uuid, uuid),
  public.mail_sent_today() to service_role;
revoke all on function public.unsubscribe_weekly_invite() from public, anon;
revoke all on function public.resubscribe_weekly_invite() from public, anon;
