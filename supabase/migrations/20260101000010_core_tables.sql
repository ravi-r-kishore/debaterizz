-- T-010: enums and core tables (PRD 10.2). RLS is enabled on every table with
-- no policies, so access is denied by default. Policies come in T-013.
-- Child accounts carry no email: contact details live in auth.users for parents only.

create type public.user_role as enum ('student', 'parent', 'mentor', 'council', 'operator');
create type public.profile_status as enum ('pending', 'active', 'suspended');
create type public.age_band as enum ('junior', 'senior');
create type public.content_status as enum ('draft', 'submitted', 'in_review', 'approved', 'rejected', 'hidden');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'student',
  status public.profile_status not null default 'pending',
  display_name text not null check (char_length(display_name) between 1 and 40),
  grade smallint check (grade between 6 and 12),
  school_text text check (char_length(school_text) <= 80),
  band public.age_band,
  photo_url text,
  photo_approved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table public.families (
  parent_id uuid not null references public.profiles (id) on delete cascade,
  child_id uuid not null references public.profiles (id) on delete cascade,
  consent_version text,
  -- Photos, chat and leaderboard are all off until the parent turns them on.
  consent_scope jsonb not null default '{"photo": false, "chat": false, "leaderboard": false}'::jsonb,
  consented_at timestamptz,
  revoked_at timestamptz,
  primary key (parent_id, child_id),
  check (parent_id <> child_id)
);
alter table public.families enable row level security;

create table public.invites (
  code text primary key,
  issued_by uuid not null references public.profiles (id),
  used_by uuid references public.profiles (id),
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.invites enable row level security;

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  child_id uuid not null references public.profiles (id) on delete cascade,
  version text not null,
  scope jsonb not null,
  given_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.consents enable row level security;
create index consents_child_idx on public.consents (child_id);

create table public.motions (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 5 and 300),
  category text,
  status public.content_status not null default 'submitted',
  submitted_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.motions enable row level security;
create index motions_status_idx on public.motions (status);

create table public.dossiers (
  id uuid primary key default gen_random_uuid(),
  motion_id uuid not null references public.motions (id) on delete cascade,
  body_md text not null default '',
  status public.content_status not null default 'draft',
  author_id uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  faculty_verified_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dossiers enable row level security;
create index dossiers_motion_idx on public.dossiers (motion_id);
create index dossiers_author_idx on public.dossiers (author_id);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  format text not null,
  level text,
  tags text[] not null default '{}',
  status public.content_status not null default 'submitted',
  created_at timestamptz not null default now()
);
alter table public.resources enable row level security;

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body_md text not null default '',
  author_id uuid references public.profiles (id) on delete set null,
  status public.content_status not null default 'draft',
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
alter table public.blog_posts enable row level security;

-- Every PRD "CONFIRM" item lives here as a setting with the PRD default.
create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
