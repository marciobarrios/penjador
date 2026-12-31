-- The page of each club on oldfootballshirts.com. `shirts` is what it lists, read when somebody scans a shirt of the
-- club and kept, so that the site gets one request for each club every few months.
create table shirt_pages (
  club_id int primary key references clubs (id) on delete cascade,
  path text not null,
  shirts jsonb not null default '[]',
  read_at timestamptz
);
