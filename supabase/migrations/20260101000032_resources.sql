-- T-043: resource library (PRD 5.3 short forms, 5.5).
--   * a resource is a title, an https link, a format, a level, a topic and a one-line description.
--     No file upload. The link rules match dossier evidence: https only, no password in the link,
--     and not on a blocked domain (or any subdomain of one).
--   * students and mentors can submit their own; it stays private to them until a council member
--     approves it through the review queue.
--   * list_resources: server-paged (12), filtered, sorted by a fixed list of columns only.

alter table public.resources
  add column url text,
  add column description text,
  add column topic text;
alter table public.resources alter column status set default 'draft';

alter table public.resources
  add constraint resources_title_len check (char_length(title) between 1 and 120),
  add constraint resources_desc_len check (description is null or char_length(description) <= 200),
  add constraint resources_topic_len check (topic is null or char_length(topic) <= 60),
  add constraint resources_format_ok check (format in ('guide', 'dossier', 'template')),
  add constraint resources_level_ok check (level is null or level in ('junior', 'senior')),
  add constraint resources_url_https check (
    url is null or (char_length(url) <= 500 and url ~ '^https://[^/?#\s@]+(/|\?|#|$)' and url !~ '\s')
  );

create function public.resource_blocked_links() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.url is not null and exists (
    select 1
    from regexp_matches(new.url, '^https://([^/?#:]+)') as m(h)
    join public.blocked_domains b
      on lower(m.h[1]) = b.domain or lower(m.h[1]) like '%.' || b.domain
  ) then
    raise exception 'that link goes to a blocked website' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger resources_blocked_links before insert or update of url on public.resources
  for each row execute function public.resource_blocked_links();

-- Reading: approved for everyone active, plus your own and the council.
drop policy resources_read on public.resources;
create policy resources_read on public.resources for select to authenticated
  using ((status = 'approved' and public.me_active()) or submitted_by = auth.uid() or public.is_council());

-- Writing: council as before, or a student or mentor adding their own private draft.
drop policy resources_write on public.resources;
create policy resources_write on public.resources for insert to authenticated
  with check (
    public.is_council()
    or (submitted_by = auth.uid() and status in ('draft', 'submitted') and approved_by is null and url is not null
        and public.me_active() and (public.is_student() or public.is_mentor()))
  );
-- The author can fix their own resource while it is a draft (changes requested puts it back there).
create policy resources_edit_own on public.resources for update to authenticated
  using (submitted_by = auth.uid() and status in ('draft', 'rejected'))
  with check (submitted_by = auth.uid() and status in ('draft', 'submitted') and approved_by is null);

create function public.list_resources(
  p_format text default null,
  p_level text default null,
  p_topic text default null,
  p_sort text default 'title',
  p_dir text default 'asc',
  p_page integer default 1
) returns table (id uuid, title text, url text, format text, level text, topic text, description text, total bigint)
language plpgsql stable set search_path = '' as $$
declare
  col text := case p_sort when 'format' then 'format' when 'level' then 'level' when 'topic' then 'topic'
                          when 'newest' then 'created_at' else 'title' end;
  dir text := case when lower(coalesce(p_dir, '')) = 'desc' then 'desc' else 'asc' end;
begin
  -- col and dir can only be one of the fixed words above, so building the text is safe.
  return query execute format(
    'select r.id, r.title, r.url, r.format, r.level, r.topic, r.description, count(*) over () as total
       from public.resources r
      where r.status = ''approved''
        and ($1 is null or r.format = $1)
        and ($2 is null or r.level = $2)
        and ($3 is null or r.topic = $3)
      order by r.%I %s, r.id
      limit 12 offset $4', col, dir)
    using nullif(btrim(p_format), ''), nullif(btrim(p_level), ''), nullif(btrim(p_topic), ''),
          (greatest(coalesce(p_page, 1), 1) - 1) * 12;
end $$;

create function public.list_resource_topics() returns setof text
language sql stable set search_path = '' as $$
  select distinct r.topic from public.resources r where r.status = 'approved' and r.topic is not null order by 1
$$;

revoke all on function public.list_resources(text, text, text, text, text, integer) from public, anon;
revoke all on function public.list_resource_topics() from public, anon;
grant execute on function public.list_resources(text, text, text, text, text, integer) to authenticated;
grant execute on function public.list_resource_topics() to authenticated;
