-- Inkspin tables for Supabase.
-- Run once: Supabase dashboard > SQL Editor > New query > paste this > Run.
-- Safe to run again.

create table if not exists public.users (
  id            uuid        primary key default gen_random_uuid(),
  name          text        not null,
  email         text        not null unique,
  password_hash text        not null,          -- bcrypt hash, never the password
  created_at    timestamptz not null default now()
);

create table if not exists public.designs (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references public.users (id) on delete cascade,
  name       text        not null,
  product    text        not null,
  data       jsonb       not null,              -- colour, layers, pattern and images
  thumbnail  text,                              -- small JPEG as a data URL
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Id of the design's public, read-only share link; null when not shared.
alter table public.designs add column if not exists share_id uuid unique;

create index if not exists designs_user_updated on public.designs (user_id, updated_at desc);

-- Only the Inkspin server, using the service role key, reads and writes
-- these tables. Row-level security with no policies blocks the public
-- anon key, so nobody can reach the data from a browser.
alter table public.users enable row level security;
alter table public.designs enable row level security;
