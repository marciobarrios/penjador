-- Which shirts of the catalogue a picture of the studio shows: a design is often worn for several seasons. Years are
-- the ones a season starts in, both included.
alter table drawings
  add column club_id int references clubs (id) on delete set null,
  add column first_year int,
  add column last_year int,
  add check ((first_year is null) = (last_year is null) and last_year >= first_year);
create index on drawings (club_id, kind);

-- The picture of each entry of the catalogue. Goalkeeper and special shirts can be several a season, so none is chosen.
create view kit_drawings as
  select distinct on (k.id) k.id as kit_id, d.id, d.version, d.status, d.decided_at
  from kits k
  join drawings d on d.club_id = k.club_id and d.kind = k.kind and k.season_start between d.first_year and d.last_year
  where k.kind in ('home', 'away', 'third')
  order by k.id, (d.status = 'approved') desc, d.first_year desc, d.id;

-- Entries that people have and that have no picture form a queue by themselves. This is what was decided about some.
create table drawing_requests (
  kit_id int primary key references kits (id) on delete cascade,
  decision text not null check (decision in ('next', 'never')),
  decided_by uuid references profiles (user_id) on delete set null,
  decided_at timestamptz not null default now()
);

-- Whether the owner lets the studio look at the photos of this shirt to draw it. Nobody else sees them for it.
alter table shirts add column lends_photos boolean not null default false;
