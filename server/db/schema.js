// The PostgreSQL tables Inkspin uses. The server runs this itself the first
// time it talks to the database, and again on every start: each statement
// only creates what is missing, so running it again changes nothing.
//
// Works on PostgreSQL 13 and later (gen_random_uuid is built in from 13).
export const SCHEMA = `
create table if not exists users (
  id            uuid        primary key default gen_random_uuid(),
  name          text        not null,
  email         text        not null unique,
  password_hash text        not null,          -- bcrypt hash, never the password
  created_at    timestamptz not null default now()
);

create table if not exists designs (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references users (id) on delete cascade,
  name       text        not null,
  product    text        not null,
  data       jsonb       not null,              -- colour, layers, pattern and images
  thumbnail  text,                              -- small JPEG as a data URL
  share_id   uuid        unique,                -- public read-only link; null when not shared
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists designs_user_updated on designs (user_id, updated_at desc);
`

// A fixed number, so every server starting at once takes the same lock while it
// creates the tables. Two servers creating the same table at once would otherwise
// fail with a duplicate-object error.
export const SCHEMA_LOCK_ID = 727274
