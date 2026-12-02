-- T-013: row-level security policies and privileges (PRD 2.3). Default deny.
-- Layers: (1) table and column privileges, (2) row policies, (3) helper functions.
-- Parent email and phone live only in auth.users, which no client role can read.
-- Account state changes (role, status, photo approval, suspension) go through server
-- functions using the service role, never through direct client updates.

-- ---------- helper functions ----------
-- Security definer so they can read profiles and families without recursing into RLS.
create function public.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and status = 'active'
$$;

create function public.me_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;

create function public.is_student() returns boolean
language sql stable security definer set search_path = '' as $$ select public.my_role() = 'student' $$;
create function public.is_parent() returns boolean
language sql stable security definer set search_path = '' as $$ select public.my_role() = 'parent' $$;
create function public.is_mentor() returns boolean
language sql stable security definer set search_path = '' as $$ select public.my_role() = 'mentor' $$;
-- Council powers include the operator's (PRD 2.3: "Operator" includes everything council can do).
create function public.is_council() returns boolean
language sql stable security definer set search_path = '' as $$ select public.my_role() in ('council', 'operator') $$;
create function public.is_operator() returns boolean
language sql stable security definer set search_path = '' as $$ select public.my_role() = 'operator' $$;
create function public.is_adult() returns boolean
language sql stable security definer set search_path = '' as $$ select public.my_role() in ('parent', 'mentor', 'operator') $$;

create function public.is_parent_of(p_child uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_parent() and exists (
    select 1 from public.families where parent_id = auth.uid() and child_id = p_child)
$$;

create function public.is_rostered(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.me_active() and exists (
    select 1 from public.debate_roles where debate_id = p_debate and user_id = auth.uid())
$$;

-- True when the other person shares at least one debate roster with me.
create function public.shares_debate(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.me_active() and exists (
    select 1 from public.debate_roles a join public.debate_roles b on a.debate_id = b.debate_id
    where a.user_id = auth.uid() and b.user_id = p_other)
$$;

create function public.has_chat_consent() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_student() and exists (
    select 1 from public.families
    where child_id = auth.uid() and revoked_at is null and coalesce((consent_scope ->> 'chat')::boolean, false))
$$;

create function public.results_published(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.results where debate_id = p_debate and published_at <= now())
$$;

-- Who may add chat text or links to a debate: consenting students and rostered mentors.
create function public.can_post_text(p_debate uuid, p_check_lock boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.has_chat_consent() or (public.is_mentor() and public.is_rostered(p_debate)))
    and (not p_check_lock or not exists (select 1 from public.debates where id = p_debate and chat_locked))
$$;

-- The Meet link is only given to rostered users and the council (T-053 builds on this).
create function public.get_meet_link(p_debate uuid) returns text
language sql stable security definer set search_path = '' as $$
  select d.meet_link from public.debates d
  where d.id = p_debate and (public.is_council() or public.is_rostered(p_debate))
$$;

revoke all on function
  public.my_role(), public.me_active(), public.is_student(), public.is_parent(), public.is_mentor(),
  public.is_council(), public.is_operator(), public.is_adult(), public.is_parent_of(uuid),
  public.is_rostered(uuid), public.shares_debate(uuid), public.has_chat_consent(),
  public.results_published(uuid), public.can_post_text(uuid, boolean), public.get_meet_link(uuid)
  from public, anon;
grant execute on function
  public.my_role(), public.me_active(), public.is_student(), public.is_parent(), public.is_mentor(),
  public.is_council(), public.is_operator(), public.is_adult(), public.is_parent_of(uuid),
  public.is_rostered(uuid), public.shares_debate(uuid), public.has_chat_consent(),
  public.results_published(uuid), public.can_post_text(uuid, boolean), public.get_meet_link(uuid)
  to authenticated;

-- ---------- privileges (anything not granted here is denied) ----------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on all tables in schema public to authenticated;
-- debates: every column except meet_link, which is read through get_meet_link().
revoke select on public.debates from authenticated;
grant select (id, motion_id, preset, starts_at, status, chair_id, timer_state, timer_started_at,
  timer_elapsed_ms, timer_speaker_position, chat_locked, created_at) on public.debates to authenticated;

grant select on public.blog_posts to anon;
grant insert on public.contact_messages to anon, authenticated;

grant update (display_name, school_text, photo_url) on public.profiles to authenticated;
grant update (consent_scope, consent_version, consented_at, revoked_at) on public.families to authenticated;
grant insert on public.invites to authenticated;
grant insert on public.consents to authenticated;
grant update (revoked_at) on public.consents to authenticated;
grant insert (text, category, submitted_by) on public.motions to authenticated;
grant update (text, category, status, approved_by) on public.motions to authenticated;
grant insert (motion_id, body_md, status, author_id) on public.dossiers to authenticated;
grant update (body_md, status, approved_by, updated_at) on public.dossiers to authenticated;
grant delete on public.dossiers to authenticated;
grant insert, update on public.resources to authenticated;
grant insert (title, body_md, author_id, status) on public.blog_posts to authenticated;
grant update (title, body_md, status, approved_by, published_at) on public.blog_posts to authenticated;
grant delete on public.blog_posts to authenticated;
grant insert, update on public.settings to authenticated;
grant insert, update, delete on public.debates to authenticated;
grant insert, update, delete on public.debate_roles to authenticated;
grant insert (debate_id, user_id, preferred_side) on public.signups to authenticated;
grant update (preferred_side, status) on public.signups to authenticated;
grant insert on public.polls to authenticated;
grant insert on public.ratings to authenticated;
grant insert on public.scores to authenticated;
grant update (style, content, strategy, feedback) on public.scores to authenticated;
grant insert, update on public.results to authenticated;
grant insert (debate_id, user_id, text) on public.chat_messages to authenticated;
grant update (blocked) on public.chat_messages to authenticated;
grant insert (debate_id, user_id, title, url) on public.links to authenticated;
grant update (blocked) on public.links to authenticated;
grant insert (debate_id, from_id, to_id) on public.poi_queue to authenticated;
grant update (status, to_id) on public.poi_queue to authenticated;
grant insert, update on public.badges to authenticated;
grant insert, delete on public.topic_votes to authenticated;
grant insert (item_type, item_id, reporter_id, reason) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
grant update (handled_at) on public.contact_messages to authenticated;

-- ---------- policies ----------
-- profiles
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_parent_of(id) or public.is_council() or public.shares_debate(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- families and consents
create policy families_read on public.families for select to authenticated
  using (parent_id = auth.uid() or child_id = auth.uid() or public.is_operator());
create policy families_update_parent on public.families for update to authenticated
  using (parent_id = auth.uid() and public.is_parent()) with check (parent_id = auth.uid());
create policy consents_read on public.consents for select to authenticated
  using (parent_id = auth.uid() or child_id = auth.uid() or public.is_operator());
create policy consents_insert_parent on public.consents for insert to authenticated
  with check (parent_id = auth.uid() and public.is_parent_of(child_id));
create policy consents_update_parent on public.consents for update to authenticated
  using (parent_id = auth.uid()) with check (parent_id = auth.uid());

-- invites
create policy invites_read on public.invites for select to authenticated using (public.is_council());
create policy invites_insert on public.invites for insert to authenticated
  with check (public.is_council() and issued_by = auth.uid());

-- motions
create policy motions_read on public.motions for select to authenticated
  using ((status = 'approved' and public.me_active())
    or submitted_by = auth.uid()
    or public.is_council()
    or (public.is_mentor() and status in ('submitted', 'in_review', 'approved')));
create policy motions_insert on public.motions for insert to authenticated
  with check (submitted_by = auth.uid() and (public.is_student() or public.is_mentor() or public.is_council()));
-- Nobody approves their own item, council and operator included.
create policy motions_review on public.motions for update to authenticated
  using (public.is_council() and submitted_by is distinct from auth.uid())
  with check (public.is_council() and submitted_by is distinct from auth.uid()
    and (approved_by is null or approved_by = auth.uid()));

-- dossiers
create policy dossiers_read on public.dossiers for select to authenticated
  using ((status = 'approved' and public.me_active())
    or author_id = auth.uid()
    or public.is_council()
    or (public.is_mentor() and status in ('submitted', 'in_review', 'approved')));
create policy dossiers_insert on public.dossiers for insert to authenticated
  with check (author_id = auth.uid() and status in ('draft', 'submitted')
    and (public.is_student() or public.is_mentor() or public.is_council()));
create policy dossiers_edit_own on public.dossiers for update to authenticated
  using (author_id = auth.uid() and status in ('draft', 'rejected'))
  with check (author_id = auth.uid() and status in ('draft', 'submitted') and approved_by is null);
create policy dossiers_review on public.dossiers for update to authenticated
  using (public.is_council() and author_id is distinct from auth.uid())
  with check (public.is_council() and author_id is distinct from auth.uid()
    and (approved_by is null or approved_by = auth.uid()));
create policy dossiers_delete_own on public.dossiers for delete to authenticated
  using (author_id = auth.uid() and status = 'draft');

-- resources
create policy resources_read on public.resources for select to authenticated
  using ((status = 'approved' and public.me_active()) or public.is_council());
create policy resources_write on public.resources for insert to authenticated with check (public.is_council());
create policy resources_update on public.resources for update to authenticated
  using (public.is_council()) with check (public.is_council());

-- blog posts (approved posts are public)
create policy blog_read_public on public.blog_posts for select to anon, authenticated using (status = 'approved');
create policy blog_read_own on public.blog_posts for select to authenticated
  using (author_id = auth.uid() or public.is_council());
create policy blog_insert on public.blog_posts for insert to authenticated
  with check (author_id = auth.uid() and status in ('draft', 'submitted')
    and (public.is_student() or public.is_mentor() or public.is_council()));
create policy blog_edit_own on public.blog_posts for update to authenticated
  using (author_id = auth.uid() and status in ('draft', 'rejected'))
  with check (author_id = auth.uid() and status in ('draft', 'submitted') and approved_by is null);
create policy blog_review on public.blog_posts for update to authenticated
  using (public.is_council() and author_id is distinct from auth.uid())
  with check (public.is_council() and author_id is distinct from auth.uid()
    and (approved_by is null or approved_by = auth.uid()));
create policy blog_delete_own on public.blog_posts for delete to authenticated
  using (author_id = auth.uid() and status = 'draft');

-- settings
create policy settings_read on public.settings for select to authenticated using (public.me_active());
create policy settings_insert on public.settings for insert to authenticated with check (public.is_operator());
create policy settings_update on public.settings for update to authenticated
  using (public.is_operator()) with check (public.is_operator());

-- debates, roster, sign-ups
create policy debates_read on public.debates for select to authenticated using (public.me_active());
create policy debates_insert on public.debates for insert to authenticated with check (public.is_council());
create policy debates_update on public.debates for update to authenticated
  using (public.is_council()) with check (public.is_council());
create policy debates_delete on public.debates for delete to authenticated using (public.is_council());

create policy debate_roles_read on public.debate_roles for select to authenticated using (public.me_active());
create policy debate_roles_insert on public.debate_roles for insert to authenticated with check (public.is_council());
create policy debate_roles_update on public.debate_roles for update to authenticated
  using (public.is_council()) with check (public.is_council());
create policy debate_roles_delete on public.debate_roles for delete to authenticated using (public.is_council());

create policy signups_read on public.signups for select to authenticated
  using (user_id = auth.uid() or public.is_council() or public.is_parent_of(user_id));
create policy signups_insert on public.signups for insert to authenticated
  with check (user_id = auth.uid() and public.is_student());
create policy signups_update_own on public.signups for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and status in ('requested', 'withdrawn'));
create policy signups_update_council on public.signups for update to authenticated
  using (public.is_council()) with check (public.is_council());

-- polls and ratings: individual rows are private; counts come from server functions later.
create policy polls_read on public.polls for select to authenticated using (user_id = auth.uid() or public.is_council());
create policy polls_insert on public.polls for insert to authenticated
  with check (user_id = auth.uid() and (public.is_student() or public.is_mentor()));
create policy ratings_read on public.ratings for select to authenticated using (rater_id = auth.uid() or public.is_council());
create policy ratings_insert on public.ratings for insert to authenticated
  with check (rater_id = auth.uid() and public.is_student());

-- scores: hidden from speakers and parents until the result is published.
create policy scores_read on public.scores for select to authenticated
  using (judge_id = auth.uid() or public.is_council()
    or ((speaker_id = auth.uid() or public.is_parent_of(speaker_id)) and public.results_published(debate_id)));
create policy scores_insert on public.scores for insert to authenticated
  with check (judge_id = auth.uid() and public.is_rostered(debate_id)
    and exists (select 1 from public.debate_roles r
      where r.debate_id = scores.debate_id and r.user_id = auth.uid() and r.role = 'judge'));
create policy scores_update on public.scores for update to authenticated
  using (judge_id = auth.uid()) with check (judge_id = auth.uid());

create policy results_read on public.results for select to authenticated
  using ((published_at <= now() and public.me_active()) or public.is_council());
create policy results_insert on public.results for insert to authenticated with check (public.is_council());
create policy results_update on public.results for update to authenticated
  using (public.is_council()) with check (public.is_council());

-- chat, links, POI queue: only with the parent's chat consent (or rostered mentor); council moderates.
create policy chat_read on public.chat_messages for select to authenticated
  using (public.is_council() or (not blocked and public.can_post_text(debate_id, false)));
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (user_id = auth.uid() and public.can_post_text(debate_id, true));
create policy chat_moderate on public.chat_messages for update to authenticated
  using (public.is_council()) with check (public.is_council());

create policy links_read on public.links for select to authenticated
  using (public.is_council() or (not blocked and public.can_post_text(debate_id, false)));
create policy links_insert on public.links for insert to authenticated
  with check (user_id = auth.uid() and public.can_post_text(debate_id, true));
create policy links_moderate on public.links for update to authenticated
  using (public.is_council()) with check (public.is_council());

create policy poi_read on public.poi_queue for select to authenticated
  using (public.is_rostered(debate_id) or public.is_council());
create policy poi_insert on public.poi_queue for insert to authenticated
  with check (from_id = auth.uid() and public.is_rostered(debate_id));
create policy poi_update on public.poi_queue for update to authenticated
  using ((public.is_rostered(debate_id) and (from_id = auth.uid() or to_id = auth.uid())) or public.is_council())
  with check ((public.is_rostered(debate_id) and (from_id = auth.uid() or to_id = auth.uid())) or public.is_council());

-- engagement (XP and badges are written by server functions only)
create policy xp_read on public.xp_events for select to authenticated
  using (user_id = auth.uid() or public.is_parent_of(user_id) or public.is_operator());
create policy badges_read on public.badges for select to authenticated using (public.me_active());
create policy badges_insert on public.badges for insert to authenticated with check (public.is_operator());
create policy badges_update on public.badges for update to authenticated
  using (public.is_operator()) with check (public.is_operator());
create policy user_badges_read on public.user_badges for select to authenticated
  using (user_id = auth.uid() or public.is_parent_of(user_id) or public.is_council());
create policy topic_votes_read on public.topic_votes for select to authenticated
  using (user_id = auth.uid() or public.is_council());
create policy topic_votes_insert on public.topic_votes for insert to authenticated
  with check (user_id = auth.uid() and public.is_student());
create policy topic_votes_delete on public.topic_votes for delete to authenticated using (user_id = auth.uid());

-- reports, audit, metrics, contact
create policy reports_read on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_council());
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.me_active());
create policy reports_update on public.reports for update to authenticated
  using (public.is_council()) with check (public.is_council());
create policy audit_read on public.audit_log for select to authenticated using (public.is_operator());
create policy metrics_read on public.metrics_daily for select to authenticated using (public.is_council());
create policy contact_insert on public.contact_messages for insert to anon, authenticated with check (true);
create policy contact_read on public.contact_messages for select to authenticated using (public.is_operator());
create policy contact_update on public.contact_messages for update to authenticated
  using (public.is_operator()) with check (public.is_operator());
