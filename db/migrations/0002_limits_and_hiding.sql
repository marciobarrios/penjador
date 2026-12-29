-- Each photo is cut out once: the request that sets this is the one that does the work.
alter table photos add column cutout_tried_at timestamptz;
update photos set cutout_tried_at = created_at;

-- Made private by an admin after a report. The owner cannot make it public again.
alter table shirts add column hidden_at timestamptz, add check (hidden_at is null or visibility = 'private');
alter table lists add column hidden_at timestamptz, add check (hidden_at is null or visibility = 'private');
