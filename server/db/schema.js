// The PostgreSQL tables Inkspin uses. The server runs this itself on first
// connect and on every start. Each statement only creates or changes what is
// missing, so running it again does nothing, and it upgrades databases made by
// earlier versions in place (designs.user_id becomes designs.created_by, and
// each user's existing designs move into their personal workspace).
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

-- A workspace owns designs, brand kits and templates. Every user has one
-- personal workspace (personal = true, owner_id = that user). Shared
-- workspaces have no owner_id; their owners are the 'owner' members.
create table if not exists workspaces (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  personal   boolean     not null default false,
  owner_id   uuid        references users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists workspaces_one_personal on workspaces (owner_id) where personal;

create table if not exists workspace_members (
  workspace_id uuid        not null references workspaces (id) on delete cascade,
  user_id      uuid        not null references users (id) on delete cascade,
  role         text        not null check (role in ('owner', 'editor', 'viewer')),
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- Older databases called the creator column user_id. Keep their rows.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'designs' and column_name = 'user_id') then
    alter table designs rename column user_id to created_by;
  end if;
end $$;

create table if not exists designs (
  id               uuid        primary key default gen_random_uuid(),
  created_by       uuid        references users (id) on delete set null,
  name             text        not null,
  product          text        not null,
  data             jsonb       not null,              -- colour, layers, pattern and images
  thumbnail        text,                              -- small JPEG as a data URL
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

alter table designs add column if not exists workspace_id uuid references workspaces (id) on delete cascade;
alter table designs add column if not exists is_template boolean not null default false;
alter table designs add column if not exists deleted_at timestamptz;          -- set when in the trash
alter table designs add column if not exists share_id uuid unique;            -- public read-only link
alter table designs add column if not exists share_expires_at timestamptz;    -- null: never expires

alter table designs drop constraint if exists designs_user_id_fkey;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'designs_created_by_fkey') then
    alter table designs add constraint designs_created_by_fkey foreign key (created_by) references users (id) on delete set null;
  end if;
end $$;

-- Give every user a personal workspace, and move their designs into it.
insert into workspaces (name, personal, owner_id)
  select 'My designs', true, u.id from users u
  on conflict (owner_id) where personal do nothing;
insert into workspace_members (workspace_id, user_id, role)
  select w.id, w.owner_id, 'owner' from workspaces w where w.personal
  on conflict do nothing;
update designs d set workspace_id = w.id
  from workspaces w
  where w.personal and w.owner_id = d.created_by and d.workspace_id is null;
delete from designs where workspace_id is null;

drop index if exists designs_user_updated;
create index if not exists designs_workspace_updated on designs (workspace_id, updated_at desc);

-- Earlier versions of a design, newest first when listed. Kept to a fixed number.
create table if not exists design_versions (
  id         uuid        primary key default gen_random_uuid(),
  design_id  uuid        not null references designs (id) on delete cascade,
  name       text        not null,
  product    text        not null,
  data       jsonb       not null,
  thumbnail  text,
  created_at timestamptz not null default now()
);
create index if not exists design_versions_design on design_versions (design_id, created_at desc);

-- Colours, fonts and a logo that a workspace reuses across its designs.
create table if not exists brand_kits (
  id           uuid        primary key default gen_random_uuid(),
  workspace_id uuid        not null references workspaces (id) on delete cascade,
  name         text        not null,
  colors       jsonb       not null default '[]',
  fonts        jsonb       not null default '[]',
  logo         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Comments on a design. Only workspace members can read or write them.
create table if not exists design_comments (
  id         uuid        primary key default gen_random_uuid(),
  design_id  uuid        not null references designs (id) on delete cascade,
  user_id    uuid        references users (id) on delete set null,
  body       text        not null,
  created_at timestamptz not null default now()
);
create index if not exists design_comments_design on design_comments (design_id, created_at);
`

// A fixed number, so every server starting at once takes the same lock while it
// creates or upgrades the tables. Two servers doing that at once would otherwise
// fail with a duplicate-object error.
export const SCHEMA_LOCK_ID = 727274
