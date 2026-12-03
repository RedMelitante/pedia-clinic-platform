-- M0 foundation: shared helpers only. No clinic or patient tables yet (those start in M1).

-- Internal helpers live in `private`, which is not exposed through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Keeps `updated_at` current on every row change (needed for audit and later offline sync).
-- Attach to each table with:
--   create trigger set_updated_at before update on public.<table>
--     for each row execute function private.set_updated_at();
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

comment on function private.set_updated_at() is
  'Trigger function: sets updated_at = now() (UTC) on update.';
