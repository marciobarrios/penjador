-- neon_auth."user" belongs to Neon Auth. A person without a profile has signed in but has no invite yet.
create extension if not exists pg_trgm;

create table profiles (
  user_id uuid primary key references neon_auth."user" (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9_]{2,23}$'),
  display_name text not null check (char_length(display_name) between 1 and 50),
  bio text not null default '' check (char_length(bio) <= 280),
  locale text not null default 'ca' check (locale in ('ca', 'es', 'en')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  role text not null default 'member' check (role in ('member', 'admin')),
  suspended_at timestamptz,
  notifications_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table invites (
  code text primary key,
  note text not null default '',
  role text not null default 'member' check (role in ('member', 'admin')),
  max_uses int not null default 1 check (max_uses between 1 and 500),
  uses int not null default 0 check (uses <= max_uses),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references profiles (user_id) on delete set null,
  created_at timestamptz not null default now()
);
alter table profiles add column invite_code text references invites (code) on delete set null;

-- `search` holds the name and aliases without accents or capitals. src/lib/normalize.ts writes it.
create table clubs (
  id int generated always as identity primary key,
  slug text not null unique,
  name text not null,
  aliases text[] not null default '{}',
  kind text not null default 'club' check (kind in ('club', 'national')),
  country text,
  founded int,
  colors text[] not null default '{}',
  wikidata_id text unique,
  wikipedia_url text,
  -- Sitelinks in Wikidata: a rough measure of fame that breaks ties between clubs with the same name.
  fame int not null default 0,
  search text not null,
  created_at timestamptz not null default now()
);
create index clubs_search on clubs using gin (search gin_trgm_ops);

-- Who made and sponsored a club's shirts, and when. Years are the ones a season starts in.
create table club_kit_periods (
  id int generated always as identity primary key,
  club_id int not null references clubs (id) on delete cascade,
  kind text not null check (kind in ('maker', 'sponsor')),
  value text not null,
  value_key text not null,
  start_year int not null,
  end_year int not null,
  source_url text not null,
  check (end_year >= start_year),
  unique (club_id, kind, value_key, start_year)
);
create index club_kit_periods_value on club_kit_periods (kind, value_key);

create table kits (
  id int generated always as identity primary key,
  slug text not null unique,
  club_id int not null references clubs (id) on delete restrict,
  season_start int not null check (season_start between 1870 and 2100),
  season_end int not null check (season_end between season_start and season_start + 5),
  kind text not null check (kind in ('home', 'away', 'third', 'goalkeeper', 'special')),
  maker text,
  sponsor text,
  colors text[] not null default '{}',
  pattern text not null default 'solid',
  reference_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'merged')),
  merged_into int references kits (id),
  created_by uuid references profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  check ((status = 'merged') = (merged_into is not null))
);
create unique index kits_one_per_season on kits (club_id, season_start, kind)
  where status <> 'merged' and kind in ('home', 'away', 'third');
create index kits_club on kits (club_id, season_start);

create table shirts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles (user_id) on delete cascade,
  kit_id int not null references kits (id),
  state text not null default 'owned' check (state in ('owned', 'wishlist')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  player text,
  number text,
  size text,
  condition text check (condition in ('new', 'excellent', 'good', 'fair', 'poor')),
  version text check (version in ('replica', 'player', 'match_worn', 'reissue')),
  long_sleeves boolean not null default false,
  label_code text,
  notes text not null default '' check (char_length(notes) <= 2000),
  -- Only the owner ever sees what they paid.
  price_cents int check (price_cents >= 0),
  price_currency text not null default 'EUR',
  bought_on date,
  created_at timestamptz not null default now()
);
create index shirts_owner on shirts (owner_id, created_at desc);
create index shirts_kit on shirts (kit_id);
create index shirts_recent on shirts (created_at desc) where visibility = 'public';

-- A photo without a shirt was uploaded but never saved. It is deleted after a day.
create table photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles (user_id) on delete cascade,
  shirt_id uuid references shirts (id) on delete cascade,
  kind text not null default 'front' check (kind in ('front', 'back', 'label', 'detail')),
  width int not null,
  height int not null,
  -- Size of the shirt cut out of the photo. Null when the cutout did not come out well.
  cutout_width int,
  cutout_height int,
  use_cutout boolean not null default false,
  created_at timestamptz not null default now(),
  check (not use_cutout or cutout_width is not null)
);
create index photos_shirt on photos (shirt_id);
create index photos_owner on photos (owner_id);

-- One row per AI reading: the quota, the bill and how often it was right.
create table scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles (user_id) on delete set null,
  photo_id uuid references photos (id) on delete set null,
  status text not null default 'running' check (status in ('running', 'done', 'failed', 'refunded')),
  model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  duration_ms int,
  result jsonb,
  shirt_id uuid references shirts (id) on delete set null,
  -- Whether the person kept the club and the season that were suggested. Null until they save.
  club_kept boolean,
  season_kept boolean,
  created_at timestamptz not null default now()
);
create index scans_user on scans (user_id, created_at desc);
create index scans_created on scans (created_at desc);

create table follows (
  follower_id uuid not null references profiles (user_id) on delete cascade,
  followed_id uuid not null references profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed on follows (followed_id, created_at desc);

create table likes (
  user_id uuid not null references profiles (user_id) on delete cascade,
  shirt_id uuid not null references shirts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, shirt_id)
);
create index likes_shirt on likes (shirt_id, created_at desc);

create table lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles (user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now()
);
create index lists_owner on lists (owner_id, created_at desc);

create table list_shirts (
  list_id uuid not null references lists (id) on delete cascade,
  shirt_id uuid not null references shirts (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (list_id, shirt_id)
);
create index list_shirts_shirt on list_shirts (shirt_id);

create table reports (
  id int generated always as identity primary key,
  reporter_id uuid references profiles (user_id) on delete set null,
  target_type text not null check (target_type in ('shirt', 'profile', 'list', 'kit')),
  target_id text not null,
  reason text not null check (reason in ('wrong_data', 'offensive', 'not_theirs', 'other')),
  note text not null default '' check (char_length(note) <= 500),
  resolved_at timestamptz,
  resolved_by uuid references profiles (user_id) on delete set null,
  created_at timestamptz not null default now()
);

create table admin_log (
  id int generated always as identity primary key,
  admin_id uuid references profiles (user_id) on delete set null,
  action text not null,
  target text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Requests for a sign-in code, as hashes, to stop people and networks that ask for too many.
create table sign_in_requests (
  email text not null,
  ip text not null,
  created_at timestamptz not null default now()
);
create index sign_in_requests_created on sign_in_requests (created_at);
