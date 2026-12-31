-- What makes a shirt special besides its condition: a new one with tags can also be signed and of a limited edition.
alter table shirts
  add column is_signed boolean not null default false,
  add column is_limited boolean not null default false;
