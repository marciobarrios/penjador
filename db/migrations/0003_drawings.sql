-- Someone above the admins: they decide which pictures of the catalogue are good, and no admin can change their account.
alter table profiles drop constraint profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in ('member', 'admin', 'superadmin'));
-- The one who set the site up, while there is nobody else.
update profiles set role = 'superadmin' where role = 'admin' and (select count(*) from profiles where role = 'admin') = 1;

-- The pictures the shirt studio makes, waiting for a person to compare them with the real shirt.
create table drawings (
  id text primary key check (id ~ '^[a-z0-9-]{3,100}$'),
  team text not null,
  season text not null,
  kind text not null check (kind in ('home', 'away', 'third', 'goalkeeper', 'special')),
  -- Changes when the pictures do, so that nobody approves one they have not seen.
  version text not null check (version ~ '^[0-9a-f]{16}$'),
  -- Photos of the real shirt. They belong to other people, so only superadmins see them.
  photos jsonb not null default '[]',
  notes text[] not null default '{}',
  sources text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'changes', 'approved')),
  comment text not null default '' check (char_length(comment) <= 2000),
  decided_by uuid references profiles (user_id) on delete set null,
  decided_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status <> 'changes' or comment <> '')
);
create index on drawings (status);
