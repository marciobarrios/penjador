-- Whether the approval that stands was the studio's own. `automatic_version` is now the version it must not approve again
-- by itself: one it approved already, or one that a person put back to wait.
alter table drawings add column is_automatic boolean not null default false;
