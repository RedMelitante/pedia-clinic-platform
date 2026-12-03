-- Guardrail for CLAUDE.md rule 1. Runs on every CI build, for every milestone.
-- It fails if any table exposed through the API:
--   * has Row Level Security turned off, or
--   * has no clinic_id column (unless it is on the allow-list below), or
--   * is clinic-owned but has no RLS policy at all.
-- Per-table cross-clinic isolation tests live next to this file, one per table.
begin;
select plan(4);

-- Tables that are deliberately not clinic-owned. Adding a table here needs a
-- reason in docs/DECISIONS.md.
create temporary table rls_guard_no_clinic_id (table_name text primary key) on commit drop;
insert into rls_guard_no_clinic_id (table_name) values
  ('clinics'),          -- the tenant itself; its id is the clinic id
  ('doctor_profiles');  -- owned by the doctor (user), shared across their clinics (D3)

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
  $$,
  'every table in public has Row Level Security enabled'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and c.relname not in (select table_name from rls_guard_no_clinic_id)
      and not exists (
        select 1 from pg_attribute a
        where a.attrelid = c.oid and a.attname = 'clinic_id'
          and a.attnotnull and not a.attisdropped
      )
  $$,
  'every clinic-owned table in public has a NOT NULL clinic_id column'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
  $$,
  'every table in public has at least one RLS policy'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not coalesce(
        (select option_value::boolean from pg_options_to_table(c.reloptions)
         where option_name = 'security_invoker'),
        false)
  $$,
  'every view in public uses security_invoker so RLS applies to the caller'
);

select * from finish();
rollback;
