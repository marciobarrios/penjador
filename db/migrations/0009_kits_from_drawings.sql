-- What the studio knows of each shirt it draws, as an entry of the catalogue says it. No colours: not said yet.
alter table drawings add column maker text;
alter table drawings add column sponsor text;
alter table drawings add column colors text[] not null default '{}';
alter table drawings add column pattern text not null default 'solid';

-- An approved picture is an entry of the catalogue for every season it was worn in, so that people find the shirt before
-- anybody has it. It is here because pictures are approved from the studio and from the admin. An entry that exists keeps
-- what it says, and only gets what it lacked. One that an admin merged into another does not come back.
create function add_kits_of_drawing() returns trigger language plpgsql as $$
begin
  insert into kits (slug, club_id, season_start, season_end, kind, maker, sponsor, colors, pattern, status)
  select
    case when exists (select 1 from kits where slug = named.slug)
      then named.slug || '-' || substr(gen_random_uuid()::text, 1, 4) else named.slug end,
    new.club_id, named.first, named.last, new.kind, new.maker, new.sponsor, new.colors, new.pattern, 'approved'
  from (
    select seasons.first, seasons.last, c.slug || '-' || seasons.first
      || case when seasons.last > seasons.first then '-' || lpad((seasons.last % 100)::text, 2, '0') else '' end
      || '-' || new.kind as slug
    from clubs c
    cross join lateral (
      -- National teams, and the clubs of some countries, play by calendar years.
      select year as first, case when c.kind = 'national' or new.season !~ '-' then year else year + 1 end as last
      from generate_series(new.first_year, new.last_year) as year
    ) seasons
    where c.id = new.club_id
  ) named
  where not exists (
    select 1 from kits
    where club_id = new.club_id and season_start = named.first and kind = new.kind and status = 'merged'
  )
  on conflict (club_id, season_start, kind) where status <> 'merged' and kind in ('home', 'away', 'third') do update set
    maker = coalesce(kits.maker, excluded.maker),
    sponsor = coalesce(kits.sponsor, excluded.sponsor),
    pattern = case when kits.colors = '{}' then excluded.pattern else kits.pattern end,
    colors = case when kits.colors = '{}' then excluded.colors else kits.colors end;
  return null;
end
$$;

create trigger add_kits after insert or update on drawings for each row
  when (new.status = 'approved' and new.club_id is not null and new.colors <> '{}' and new.kind in ('home', 'away', 'third'))
  execute function add_kits_of_drawing();
