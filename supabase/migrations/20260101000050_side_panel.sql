-- T-064: side panel chat and source links (PRD 3.5, 8). The rules sit in triggers on the tables, so
-- every write path obeys them (functions below and direct inserts alike). Settings (CONFIRM in the
-- PRD, so changeable without code): chat.slow_mode_seconds (default 5), chat.max_per_minute (10),
-- chat.max_links_per_user (5). Changes are broadcast on the private channel debate:<id>:chat, which
-- only rostered, chat-consenting members and acting council can listen to; no client can send.

alter table public.links add column at timestamptz not null default now();
alter table public.links add constraint links_title_not_empty check (char_length(btrim(title)) >= 1);
create index links_debate_idx on public.links (debate_id, at);

create function public.chat_setting(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric::int
                          when jsonb_typeof(value) = 'string' and (value #>> '{}') ~ '^[0-9]{1,6}$' then (value #>> '{}')::int end
                   from public.settings where key = p_key), p_default)
$$;

-- True when the text contains a listed word as a whole word, ignoring case and punctuation.
create function public.chat_has_filtered_word(p_text text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.word_filter w
    where position(' ' || w.word || ' ' in ' ' || btrim(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', ' ', 'g')) || ' ') > 0)
$$;

create function public.chat_broadcast(p_debate uuid, p_event text, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(p_payload, p_event, 'debate:' || p_debate || ':chat', true);
exception when others then null;
end $$;

create function public.chat_message_json(m public.chat_messages) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'debate_id', m.debate_id, 'user_id', m.user_id,
    'name', coalesce((select display_name from public.profiles where id = m.user_id), 'Someone'),
    'text', m.text, 'at', m.at)
$$;

create function public.link_json(l public.links) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'debate_id', l.debate_id, 'user_id', l.user_id,
    'name', coalesce((select display_name from public.profiles where id = l.user_id), 'Someone'),
    'title', l.title, 'url', l.url, 'at', l.at)
$$;

-- Rules for every new chat message.
create function public.chat_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_at timestamptz;
  slow int := public.chat_setting('chat.slow_mode_seconds', 5);
begin
  if public.chat_has_filtered_word(new.text) then
    raise exception 'that message uses a word we do not allow' using errcode = 'P0001';
  end if;
  if auth.uid() is null then
    return new; -- seed and server maintenance writes; slow mode and caps are for people
  end if;
  select max(at) into last_at from public.chat_messages where debate_id = new.debate_id and user_id = new.user_id;
  if slow > 0 and last_at is not null and last_at > clock_timestamp() - make_interval(secs => slow) then
    raise exception 'slow mode is on: wait a few seconds' using errcode = 'P0001';
  end if;
  if (select count(*) from public.chat_messages
      where debate_id = new.debate_id and user_id = new.user_id and at > clock_timestamp() - interval '1 minute')
     >= public.chat_setting('chat.max_per_minute', 10) then
    raise exception 'too many messages in a minute' using errcode = 'P0001';
  end if;
  new.at := clock_timestamp();
  return new;
end $$;
create trigger chat_rules before insert on public.chat_messages
  for each row execute function public.chat_before_insert();

create function public.chat_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and not new.blocked then
    perform public.chat_broadcast(new.debate_id, 'msg', public.chat_message_json(new));
  elsif tg_op = 'UPDATE' and new.blocked and not old.blocked then
    perform public.chat_broadcast(new.debate_id, 'del', jsonb_build_object('id', new.id, 'debate_id', new.debate_id));
  end if;
  return null;
end $$;
create trigger chat_announce after insert or update of blocked on public.chat_messages
  for each row execute function public.chat_after_change();

-- Rules for every new source link: https only, no credentials, no spaces, no blocked domain.
create function public.link_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare host text;
begin
  new.title := btrim(new.title);
  if char_length(new.url) > 500 or new.url !~ '^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][^[:space:]]*)?$' then
    raise exception 'links must start with https:// and have no spaces' using errcode = '23514';
  end if;
  host := lower(substring(new.url from '^https://([^/?#:]+)'));
  if exists (select 1 from public.blocked_domains b where host = b.domain or host like '%.' || b.domain) then
    raise exception 'that website is blocked' using errcode = '23514';
  end if;
  if public.chat_has_filtered_word(new.title) then
    raise exception 'that title uses a word we do not allow' using errcode = 'P0001';
  end if;
  if (select count(*) from public.links where debate_id = new.debate_id and user_id = new.user_id)
     >= public.chat_setting('chat.max_links_per_user', 5) then
    raise exception 'you have shared the most links allowed' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger link_rules before insert on public.links
  for each row execute function public.link_before_insert();

create function public.link_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and not new.blocked then
    perform public.chat_broadcast(new.debate_id, 'link', public.link_json(new));
  elsif tg_op = 'UPDATE' and new.blocked and not old.blocked then
    perform public.chat_broadcast(new.debate_id, 'unlink', jsonb_build_object('id', new.id, 'debate_id', new.debate_id));
  end if;
  return null;
end $$;
create trigger link_announce after insert or update of blocked on public.links
  for each row execute function public.link_after_change();

-- Who may use the panel in a debate: on the roster with the parent's chat consent, or acting council.
create function public.chat_member(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.me_active()
    and ((public.is_rostered(p_debate) and public.can_post_text(p_debate, false)) or public.council_can_view())
$$;

create function public.chat_send(p_debate uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.debates;
  m public.chat_messages;
begin
  if auth.uid() is null or not public.me_active() or not public.is_rostered(p_debate)
     or not public.can_post_text(p_debate, true) or public.is_muted(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.debates where id = p_debate;
  if not found or d.status <> 'live' then
    raise exception 'chat is only open while the debate is live' using errcode = 'P0001';
  end if;
  insert into public.chat_messages (debate_id, user_id, text) values (p_debate, auth.uid(), btrim(coalesce(p_text, '')))
    returning * into m;
  return public.chat_message_json(m);
end $$;

create function public.chat_list(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.chat_member(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(public.chat_message_json(x) order by x.at)
    from (select * from public.chat_messages where debate_id = p_debate and not blocked order by at desc limit 100) x), '[]'::jsonb);
end $$;

create function public.link_add(p_debate uuid, p_title text, p_url text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.links;
begin
  if auth.uid() is null or not public.me_active() or not public.is_rostered(p_debate)
     or not public.can_post_text(p_debate, true) or public.is_muted(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.links (debate_id, user_id, title, url)
    values (p_debate, auth.uid(), coalesce(p_title, ''), coalesce(p_url, '')) returning * into l;
  return public.link_json(l);
end $$;

create function public.link_list(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.chat_member(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(public.link_json(x) order by x.at)
    from (select * from public.links where debate_id = p_debate and not blocked order by at desc limit 50) x), '[]'::jsonb);
end $$;

-- Moderator of this debate, or acting council.
create function public.chat_can_moderate(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.me_active() and (
    public.council_can_act() or exists (
      select 1 from public.debate_roles where debate_id = p_debate and user_id = auth.uid() and role = 'moderator'))
$$;

create function public.chat_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_debate uuid;
begin
  select debate_id into v_debate from public.chat_messages where id = p_id;
  if v_debate is null or not public.chat_can_moderate(v_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.chat_messages set blocked = true where id = p_id;
end $$;

create function public.link_remove(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_debate uuid;
begin
  select debate_id into v_debate from public.links where id = p_id;
  if v_debate is null or not public.chat_can_moderate(v_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.links set blocked = true where id = p_id;
end $$;

create function public.chat_mute(p_debate uuid, p_user uuid, p_minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.chat_can_moderate(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then
    raise exception 'a mute lasts 1 minute to 24 hours' using errcode = '22023';
  end if;
  if p_user is null or p_user = auth.uid()
     or exists (select 1 from public.profiles where id = p_user and role in ('council', 'operator')) then
    raise exception 'that person cannot be muted here' using errcode = '42501';
  end if;
  insert into public.chat_mutes (user_id, debate_id, until, reason, muted_by)
    values (p_user, p_debate, now() + make_interval(mins => p_minutes), 'Muted by the moderator', auth.uid());
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'chat_mute', 'debate:' || p_debate);
end $$;

create function public.chat_topic_ok(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_debate uuid;
begin
  if p_topic is null or p_topic !~ '^debate:[0-9a-f-]{36}:chat$' then return false; end if;
  begin
    v_debate := split_part(p_topic, ':', 2)::uuid;
  exception when others then return false;
  end;
  return public.chat_member(v_debate);
end $$;

revoke all on function public.chat_setting(text, int), public.chat_has_filtered_word(text),
  public.chat_broadcast(uuid, text, jsonb), public.chat_message_json(public.chat_messages),
  public.link_json(public.links), public.chat_before_insert(), public.chat_after_change(),
  public.link_before_insert(), public.link_after_change(), public.chat_member(uuid),
  public.chat_can_moderate(uuid), public.chat_send(uuid, text), public.chat_list(uuid),
  public.link_add(uuid, text, text), public.link_list(uuid), public.chat_delete(uuid),
  public.link_remove(uuid), public.chat_mute(uuid, uuid, integer), public.chat_topic_ok(text) from public, anon;
grant execute on function public.chat_send(uuid, text), public.chat_list(uuid), public.link_add(uuid, text, text),
  public.link_list(uuid), public.chat_delete(uuid), public.link_remove(uuid),
  public.chat_mute(uuid, uuid, integer), public.chat_topic_ok(text), public.chat_can_moderate(uuid) to authenticated;
-- The policies call these as the signed-in user, so they need execute too (they only describe the caller).
grant execute on function public.chat_member(uuid), public.chat_setting(text, int) to authenticated;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy chat_listen on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and public.chat_topic_ok(realtime.topic()))$p$;
  end if;
end $$;
