-- T-026: Operator "pending families" queue (OPERATOR-CONSOLE O-30). The Operator (or Deputy, who
-- also holds the operator role) sees each new family and can approve, ask for more, flag or decline.
-- Admin tools need an authenticator-app sign-in: the JWT must carry aal = 'aal2'.
-- Parent email is not returned here: it lives in auth.users and the console reads it through a
-- server function later. The Deputy rule (no approvals until a Deputy exists) is added in T-026a.

-- True for a council member or operator who signed in with the authenticator app (aal2).
create function public.is_admin_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_council() and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;
create function public.is_operator_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_operator() and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;
revoke all on function public.is_admin_mfa() from public, anon;
revoke all on function public.is_operator_mfa() from public, anon;
grant execute on function public.is_admin_mfa() to authenticated;
grant execute on function public.is_operator_mfa() to authenticated;

create table public.family_reviews (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  decision text not null check (decision in ('approve', 'ask_more', 'flag', 'decline')),
  note text check (char_length(note) <= 500),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz not null default now()
);
alter table public.family_reviews enable row level security;
revoke all on public.family_reviews from public, anon, authenticated;
create index family_reviews_parent_idx on public.family_reviews (parent_id);

create function public.pending_families() returns table (
  parent_id uuid, declared_at timestamptz, child_display_name text, child_grade smallint,
  school_text text, last_decision text
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_operator_mfa() then
    raise exception 'operator sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  return query
    select pd.parent_id, pd.declared_at, c.display_name, c.grade, c.school_text,
      (select r.decision from public.family_reviews r where r.parent_id = pd.parent_id
         order by r.decided_at desc limit 1)
    from public.parent_declarations pd
    join public.profiles p on p.id = pd.parent_id and p.role = 'parent' and p.status = 'pending'
    left join lateral (
      select pc.display_name, pc.grade, pc.school_text
      from public.families f join public.profiles pc on pc.id = f.child_id
      where f.parent_id = pd.parent_id order by pc.created_at limit 1) c on true
    order by pd.declared_at asc;
end $$;

-- Returns 'ok'. Bad decisions raise 22023; wrong caller raises 42501.
create function public.decide_family(p_parent uuid, p_decision text, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  note_clean text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_operator_mfa() then
    raise exception 'operator sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  if p_decision not in ('approve', 'ask_more', 'flag', 'decline') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_parent and role = 'parent' and status = 'pending') then
    raise exception 'not a pending parent' using errcode = '22023';
  end if;
  if p_decision in ('decline', 'ask_more', 'flag') and note_clean is null then
    raise exception 'a note is needed for this decision' using errcode = '22023';
  end if;
  if char_length(coalesce(note_clean, '')) > 500 then
    raise exception 'note too long' using errcode = '22023';
  end if;

  insert into public.family_reviews (parent_id, decision, note, decided_by)
    values (p_parent, p_decision, note_clean, me);
  if p_decision = 'approve' then
    update public.profiles set status = 'active' where id = p_parent;
  elsif p_decision = 'decline' then
    update public.profiles set status = 'suspended' where id = p_parent;
  end if;
  perform public.audit_parent_action(me, 'family_' || p_decision, 'profiles:' || p_parent::text);
  return 'ok';
end $$;

revoke all on function public.pending_families() from public, anon;
revoke all on function public.decide_family(uuid, text, text) from public, anon;
grant execute on function public.pending_families() to authenticated;
grant execute on function public.decide_family(uuid, text, text) to authenticated;
