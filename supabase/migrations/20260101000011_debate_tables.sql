-- T-011: debate tables and timer state (PRD 10.2, 10.3). RLS on, no policies (default deny).
-- There is deliberately no table for private messages between users.

create type public.debate_status as enum ('scheduled', 'open', 'live', 'finished', 'cancelled');
create type public.debate_side as enum ('prop', 'opp');
create type public.signup_status as enum ('requested', 'confirmed', 'waitlist', 'withdrawn');
create type public.poll_phase as enum ('before', 'after');
create type public.timer_state as enum ('idle', 'running', 'paused', 'finished');
create type public.poi_status as enum ('waiting', 'offered', 'accepted', 'declined', 'withdrawn');

create table public.debates (
  id uuid primary key default gen_random_uuid(),
  motion_id uuid references public.motions (id) on delete set null,
  preset text not null default 'wsdc',
  starts_at timestamptz not null,
  meet_link text,
  status public.debate_status not null default 'scheduled',
  chair_id uuid references public.profiles (id) on delete set null,
  -- Timer: server start time plus elapsed so far; each browser counts locally.
  timer_state public.timer_state not null default 'idle',
  timer_started_at timestamptz,
  timer_elapsed_ms integer not null default 0 check (timer_elapsed_ms >= 0),
  timer_speaker_position smallint check (timer_speaker_position >= 0),
  chat_locked boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.debates enable row level security;
create index debates_starts_idx on public.debates (starts_at);

create table public.debate_roles (
  debate_id uuid not null references public.debates (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null,
  side public.debate_side,
  position smallint,
  primary key (debate_id, user_id, role)
);
alter table public.debate_roles enable row level security;

create table public.signups (
  debate_id uuid not null references public.debates (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  preferred_side public.debate_side,
  status public.signup_status not null default 'requested',
  created_at timestamptz not null default now(),
  primary key (debate_id, user_id)
);
alter table public.signups enable row level security;

create table public.polls (
  debate_id uuid not null references public.debates (id) on delete cascade,
  phase public.poll_phase not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  vote public.debate_side not null,
  at timestamptz not null default now(),
  primary key (debate_id, phase, user_id)
);
alter table public.polls enable row level security;

create table public.ratings (
  debate_id uuid not null references public.debates (id) on delete cascade,
  speaker_id uuid not null references public.profiles (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  score smallint not null check (score between 1 and 5),
  primary key (debate_id, speaker_id, rater_id),
  check (speaker_id <> rater_id)
);
alter table public.ratings enable row level security;

create table public.scores (
  debate_id uuid not null references public.debates (id) on delete cascade,
  judge_id uuid not null references public.profiles (id) on delete cascade,
  speaker_id uuid not null references public.profiles (id) on delete cascade,
  style smallint not null check (style between 0 and 40),
  content smallint not null check (content between 0 and 40),
  strategy smallint not null check (strategy between 0 and 20),
  feedback text,
  primary key (debate_id, judge_id, speaker_id)
);
alter table public.scores enable row level security;

create table public.results (
  debate_id uuid primary key references public.debates (id) on delete cascade,
  winner_side public.debate_side,
  recap_md text,
  published_at timestamptz
);
alter table public.results enable row level security;

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 300),
  blocked boolean not null default false,
  at timestamptz not null default now()
);
alter table public.chat_messages enable row level security;
create index chat_messages_debate_idx on public.chat_messages (debate_id, at);

create table public.links (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  url text not null,
  blocked boolean not null default false
);
alter table public.links enable row level security;

create table public.poi_queue (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid references public.profiles (id) on delete cascade,
  status public.poi_status not null default 'waiting',
  at timestamptz not null default now()
);
alter table public.poi_queue enable row level security;
create index poi_queue_debate_idx on public.poi_queue (debate_id, at);
