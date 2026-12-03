begin;
select plan(2);

create temporary table updated_at_probe (
  id int primary key,
  label text,
  updated_at timestamptz not null default now()
) on commit drop;

create trigger set_updated_at before update on updated_at_probe
  for each row execute function private.set_updated_at();

insert into updated_at_probe (id, label, updated_at)
values (1, 'before', '2000-01-01T00:00:00Z');

update updated_at_probe set label = 'after' where id = 1;

select is(
  (select updated_at from updated_at_probe where id = 1),
  now(),
  'set_updated_at() stamps the row with the current time on update'
);

select ok(
  not has_schema_privilege('authenticated', 'private', 'usage')
    and not has_schema_privilege('anon', 'private', 'usage'),
  'the private schema is not usable by API roles'
);

select * from finish();
rollback;
