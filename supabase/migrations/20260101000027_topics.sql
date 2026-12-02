-- T-041: motions and topics (PRD 5.1, 12.6). Adds the topic page content and a server-paged list.
-- Approved motions are the topics. Points for and against live in topic_points: written by the
-- council only, readable by active members once the motion is approved. No AI-written topics.

alter table public.motions
  add column context text check (char_length(context) <= 2000),
  add column why_good text check (char_length(why_good) <= 200);
-- A student proposing a motion gives text, one line on why it is good, and a category.
-- Context is council-reviewed content; it is only visible together with the approved motion.
grant insert (why_good, context) on public.motions to authenticated;
grant update (context) on public.motions to authenticated;

alter table public.motions add constraint motions_category_len check (char_length(category) <= 40);

create table public.topic_points (
  id uuid primary key default gen_random_uuid(),
  motion_id uuid not null references public.motions (id) on delete cascade,
  side public.debate_side not null,
  point text not null check (char_length(point) between 3 and 400),
  counterpoint text check (char_length(counterpoint) <= 400),
  source_label text check (char_length(source_label) <= 80),
  source_url text check (source_url ~* '^https://[^[:space:]]+$' and char_length(source_url) <= 500),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
alter table public.topic_points enable row level security;
create index topic_points_motion_idx on public.topic_points (motion_id, side, position);

revoke all on public.topic_points from public, anon, authenticated;
grant select, insert, update, delete on public.topic_points to authenticated;
create policy topic_points_read on public.topic_points for select to authenticated
  using (public.is_council()
    or (public.me_active() and exists (
      select 1 from public.motions m where m.id = motion_id and m.status = 'approved')));
create policy topic_points_write on public.topic_points for all to authenticated
  using (public.is_council()) with check (public.is_council());

-- Topic list, 12 per page, filtered and paged on the server. Runs as the caller, so the
-- motions policy decides what is visible; the status filter keeps everything but approved out.
create function public.list_topics(p_category text default null, p_search text default null, p_page integer default 1)
returns table (id uuid, text text, category text, total bigint)
language sql stable set search_path = '' as $$
  select m.id, m.text, m.category, count(*) over () as total
  from public.motions m
  where m.status = 'approved'
    and (nullif(btrim(p_category), '') is null or m.category = btrim(p_category))
    and (nullif(btrim(p_search), '') is null
         or m.text ilike '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by m.created_at desc, m.id
  limit 12 offset (greatest(coalesce(p_page, 1), 1) - 1) * 12
$$;

create function public.list_topic_categories() returns setof text
language sql stable set search_path = '' as $$
  select distinct m.category from public.motions m
  where m.status = 'approved' and m.category is not null order by 1
$$;

revoke all on function public.list_topics(text, text, integer) from public, anon;
revoke all on function public.list_topic_categories() from public, anon;
grant execute on function public.list_topics(text, text, integer) to authenticated;
grant execute on function public.list_topic_categories() to authenticated;
