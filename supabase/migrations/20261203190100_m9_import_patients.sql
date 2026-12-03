-- M9: bring a clinic's existing patient list in from a spreadsheet.
-- Runs as the signed-in user, so RLS and register_patient's own checks apply.
-- All rows are imported in one transaction: if one fails, none are saved.
-- A child already on file (same first name, last name and date of birth) is
-- skipped. Reminder consent is never imported; it is recorded in person.
create or replace function public.import_patients(p_clinic_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_row jsonb;
  v_imported integer := 0;
  v_skipped integer := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'expected up to 500 rows' using errcode = '22023';
  end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    if exists (
      select 1 from public.patients p
      where p.clinic_id = p_clinic_id and p.deleted_at is null
        and lower(btrim(p.first_name)) = lower(btrim(v_row ->> 'firstName'))
        and lower(btrim(p.last_name)) = lower(btrim(v_row ->> 'lastName'))
        and p.dob = (v_row ->> 'dob')::date
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    perform public.register_patient(
      p_clinic_id => p_clinic_id,
      p_first_name => v_row ->> 'firstName',
      p_middle_name => v_row ->> 'middleName',
      p_last_name => v_row ->> 'lastName',
      p_sex => (v_row ->> 'sex')::public.sex,
      p_dob => (v_row ->> 'dob')::date,
      p_guardian_name => v_row ->> 'guardianName',
      p_guardian_relationship => v_row ->> 'relationship',
      p_guardian_mobile => v_row ->> 'mobile',
      p_guardian_email => v_row ->> 'email',
      p_reminder_consent => false
    );
    v_imported := v_imported + 1;
  end loop;
  return jsonb_build_object('imported', v_imported, 'skipped', v_skipped);
end;
$$;
revoke all on function public.import_patients(uuid, jsonb) from public, anon;
grant execute on function public.import_patients(uuid, jsonb) to authenticated;
