-- T-090: parent dashboard (PRD 7, 12.6). Data side. Only the parent linked in `families` can use these.
--  parent_children()        the parent's children with their consent switches
--  parent_child_xp(child)   XP history only (kind, points, date). No activity trail.
--  parent_export_child()    everything held about the child as JSON plus a Markdown text (the browser zips them)
--  parent_delete_child()    deletes the child's login, profile and every row about them; needs the word DELETE
-- Other people's data is never included: judges are not named, other children's text is left out.
-- Approved public content the child wrote (motions, dossiers, posts) stays but loses its author link;
-- unapproved drafts are deleted. The audit log keeps "delete_child" and an opaque id, no name.

create table public.storage_cleanup (
  id bigint generated always as identity primary key,
  bucket text not null,
  path text not null,
  queued_at timestamptz not null default now()
);
alter table public.storage_cleanup enable row level security;
revoke all on public.storage_cleanup from public, anon, authenticated;

create function public.pending_storage_cleanup() returns table (id bigint, bucket text, path text)
language sql security definer set search_path = '' as $$
  select c.id, c.bucket, c.path from public.storage_cleanup c order by c.id limit 200
$$;
create function public.done_storage_cleanup(p_ids bigint[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.storage_cleanup where id = any (p_ids)
$$;
revoke all on function public.pending_storage_cleanup(), public.done_storage_cleanup(bigint[]) from public, anon, authenticated;
grant execute on function public.pending_storage_cleanup(), public.done_storage_cleanup(bigint[]) to service_role;

create function public.parent_children()
returns table (child_id uuid, display_name text, grade smallint, status public.profile_status,
               consent jsonb, consented_at timestamptz, revoked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'parent') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.id, p.display_name, p.grade, p.status, f.consent_scope, f.consented_at, f.revoked_at
    from public.families f join public.profiles p on p.id = f.child_id
    where f.parent_id = auth.uid()
    order by p.display_name;
end $$;

create function public.parent_child_xp(p_child uuid)
returns table (kind text, points integer, at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.parent_owns_child(auth.uid(), p_child) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query select e.kind, e.points, e.at from public.xp_events e where e.user_id = p_child order by e.at desc limit 500;
end $$;

create function public.parent_export_child(p_child uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb;
  md text;
  prof public.profiles;
begin
  if auth.uid() is null or not public.parent_owns_child(auth.uid(), p_child) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into prof from public.profiles where id = p_child;
  j := jsonb_build_object(
    'exported_at', now(),
    'profile', jsonb_build_object('display_name', prof.display_name, 'grade', prof.grade,
                 'school', prof.school_text, 'status', prof.status, 'joined', prof.created_at),
    'consent', (select coalesce(jsonb_agg(jsonb_build_object('version', c.version, 'scope', c.scope,
                 'given_at', c.given_at, 'revoked_at', c.revoked_at) order by c.given_at), '[]')
                from public.consents c where c.child_id = p_child),
    'xp_events', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'points', e.points, 'at', e.at) order by e.at), '[]')
                from public.xp_events e where e.user_id = p_child),
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('badge', b.badge_id, 'awarded_at', b.awarded_at)), '[]')
                from public.user_badges b where b.user_id = p_child),
    'debate_roles', (select coalesce(jsonb_agg(jsonb_build_object('debate', r.debate_id, 'role', r.role, 'side', r.side, 'position', r.position)), '[]')
                from public.debate_roles r where r.user_id = p_child),
    'signups', (select coalesce(jsonb_agg(jsonb_build_object('debate', s.debate_id, 'status', s.status, 'at', s.created_at)), '[]')
                from public.signups s where s.user_id = p_child),
    'feedback_received', (select coalesce(jsonb_agg(jsonb_build_object('debate', s.debate_id, 'style', s.style,
                 'content', s.content, 'strategy', s.strategy, 'feedback', s.feedback)), '[]')
                from public.scores s where s.speaker_id = p_child
                  and exists (select 1 from public.results r where r.debate_id = s.debate_id and r.published_at is not null)),
    'chat_messages', (select coalesce(jsonb_agg(jsonb_build_object('debate', m.debate_id, 'text', m.text, 'at', m.at) order by m.at), '[]')
                from public.chat_messages m where m.user_id = p_child),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('debate', l.debate_id, 'title', l.title, 'url', l.url)), '[]')
                from public.links l where l.user_id = p_child),
    'dossiers', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'status', d.status, 'body', d.body_md, 'updated_at', d.updated_at)), '[]')
                from public.dossiers d where d.author_id = p_child),
    'blog_posts', (select coalesce(jsonb_agg(jsonb_build_object('title', b.title, 'status', b.status, 'body', b.body_md)), '[]')
                from public.blog_posts b where b.author_id = p_child),
    'motions_suggested', (select coalesce(jsonb_agg(jsonb_build_object('text', m.text, 'status', m.status)), '[]')
                from public.motions m where m.submitted_by = p_child),
    'topic_votes', (select coalesce(jsonb_agg(jsonb_build_object('motion', v.motion_id, 'at', v.at)), '[]')
                from public.topic_votes v where v.user_id = p_child),
    'audience_polls', (select coalesce(jsonb_agg(jsonb_build_object('debate', p.debate_id, 'phase', p.phase, 'vote', p.vote, 'at', p.at)), '[]')
                from public.polls p where p.user_id = p_child)
  );
  md := '# Data held about ' || prof.display_name || E'\n\n'
    || 'Exported on ' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD') || E' (IST).\n\n'
    || '- Grade: ' || coalesce(prof.grade::text, 'not set') || E'\n'
    || '- Joined: ' || to_char(prof.created_at, 'YYYY-MM-DD') || E'\n'
    || '- XP events: ' || jsonb_array_length(j -> 'xp_events') || E'\n'
    || '- Badges: ' || jsonb_array_length(j -> 'badges') || E'\n'
    || '- Debates joined: ' || jsonb_array_length(j -> 'debate_roles') || E'\n'
    || '- Chat messages: ' || jsonb_array_length(j -> 'chat_messages') || E'\n'
    || '- Dossiers: ' || jsonb_array_length(j -> 'dossiers') || E'\n\n'
    || E'The full details are in export.json. Judges and other students are not named in this export.\n';
  perform public.audit_parent_action(auth.uid(), 'export_child', 'profiles:' || p_child::text);
  return j || jsonb_build_object('markdown', md);
end $$;

create function public.parent_delete_child(p_child uuid, p_confirm text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.parent_owns_child(auth.uid(), p_child) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_confirm is distinct from 'DELETE' then
    raise exception 'type DELETE to confirm' using errcode = 'P0001';
  end if;
  -- the audit entry first, with an opaque id only
  perform public.audit_parent_action(auth.uid(), 'delete_child', 'profiles:' || p_child::text);

  update public.invites set used_by = null where used_by = p_child;
  delete from public.review_items
    where author_id = p_child or (item_type = 'dossier' and item_id in
      (select id from public.dossiers where author_id = p_child and status <> 'approved'));
  delete from public.dossiers where author_id = p_child and status <> 'approved';
  delete from public.blog_posts where author_id = p_child and status <> 'approved';
  delete from public.motions where submitted_by = p_child and status <> 'approved';
  -- Storage does not allow deleting its tables from SQL. Queue the child's photo files; the nightly job
  -- removes them through the Storage API (service role).
  if to_regclass('storage.objects') is not null then
    insert into public.storage_cleanup (bucket, path)
      select o.bucket_id, o.name from storage.objects o
      where o.bucket_id = 'profile-photos' and o.name like p_child::text || '/%';
  end if;
  -- the login; the profile and every row that cascades from it go with it, families included
  delete from auth.users where id = p_child;
  return 'ok';
end $$;

revoke all on function public.parent_children(), public.parent_child_xp(uuid), public.parent_export_child(uuid),
  public.parent_delete_child(uuid, text) from public, anon;
grant execute on function public.parent_children(), public.parent_child_xp(uuid), public.parent_export_child(uuid),
  public.parent_delete_child(uuid, text) to authenticated;
