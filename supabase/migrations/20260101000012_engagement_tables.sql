-- T-012: engagement, reports, audit, metrics (PRD 10.2, 13.1). RLS on, no policies (default deny).
-- No follow, friend or private-message tables exist, by design.

create type public.report_status as enum ('open', 'in_review', 'actioned', 'dismissed');

create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  points integer not null check (points >= 0),
  at timestamptz not null default now()
);
alter table public.xp_events enable row level security;
create index xp_events_user_idx on public.xp_events (user_id, at);

create table public.badges (
  id text primary key,
  name text not null,
  description text not null,
  created_at timestamptz not null default now()
);
alter table public.badges enable row level security;

create table public.user_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge_id text not null references public.badges (id) on delete cascade,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);
alter table public.user_badges enable row level security;

create table public.topic_votes (
  motion_id uuid not null references public.motions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (motion_id, user_id)
);
alter table public.topic_votes enable row level security;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  item_type text not null,
  item_id uuid not null,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text check (char_length(reason) <= 500),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
create index reports_status_idx on public.reports (status);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id) on delete set null,
  action text not null,
  target text,
  at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create index audit_log_at_idx on public.audit_log (at);

-- Aggregate counts only, from our own database (PRD 13.1). No per-user column.
create table public.metrics_daily (
  date date not null,
  metric text not null,
  band public.age_band,
  value bigint not null check (value >= 0)
);
alter table public.metrics_daily enable row level security;
create unique index metrics_daily_key on public.metrics_daily (date, metric, coalesce(band::text, ''));

-- Public contact form. Stores no child data; parents or adults write here.
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 80),
  reply_to text not null check (char_length(reply_to) <= 120),
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
alter table public.contact_messages enable row level security;
