-- The version the studio approved by itself, after two independent reviews. It stays when a person takes that back, so
-- that the same pictures are never approved like that again.
alter table drawings add column automatic_version text;
