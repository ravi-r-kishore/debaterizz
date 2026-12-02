-- T-045: public blog (PRD 5.6). No student names or photos on public pages.
--   * visitors read approved posts through two functions that return no author or approver;
--     the table itself only shows anon the columns it needs (never author_id or approved_by).
--   * limits on title and body.

revoke select on public.blog_posts from anon;
grant select (id, title, body_md, published_at, status) on public.blog_posts to anon;

alter table public.blog_posts
  add constraint blog_title_len check (char_length(title) between 1 and 120),
  add constraint blog_body_len check (char_length(body_md) <= 20000);

create function public.list_blog_posts(p_page integer default 1)
returns table (id uuid, title text, excerpt text, published_at timestamptz, total bigint)
language sql stable security definer set search_path = '' as $$
  select b.id, b.title, left(b.body_md, 300), b.published_at, count(*) over ()
    from public.blog_posts b
   where b.status = 'approved'
   order by b.published_at desc nulls last, b.id
   limit 10 offset (greatest(coalesce(p_page, 1), 1) - 1) * 10
$$;

create function public.get_blog_post(p_id uuid)
returns table (id uuid, title text, body_md text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.title, b.body_md, b.published_at
    from public.blog_posts b
   where b.id = p_id and b.status = 'approved'
$$;

grant execute on function public.list_blog_posts(integer), public.get_blog_post(uuid) to anon, authenticated;
