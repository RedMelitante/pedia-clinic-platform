-- M9: two-step sign-in is enforced in the database for owners and doctors;
-- patient import.
-- All people here are fake.
begin;
select plan(19);

-- ---------------------------------------------------------------------------
-- Test helpers
-- ---------------------------------------------------------------------------
create schema if not exists tests;
grant usage on schema tests to authenticated, anon;

create or replace function tests.make_user(p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role, instance_id)
  values (v_id, p_email, 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  return v_id;
end;
$$;

create or replace function tests.uid(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = p_email;
$$;

create or replace function tests.login(p_email text) returns void
language plpgsql set search_path = '' as $$
declare v_id uuid := tests.uid(p_email);
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id, 'email', p_email, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.logout() returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'postgres', true);
end;
$$;

create temporary table ids (key text primary key, id uuid, token text) on commit drop;
grant all on ids to authenticated;

insert into ids (key, id) values
  ('owner_a', tests.make_user('owner.a@example.test')),
  ('doctor_a', tests.make_user('doctor.a@example.test')),
  ('secretary_a', tests.make_user('secretary.a@example.test')),
  ('owner_b', tests.make_user('owner.b@example.test'));

select tests.login('owner.a@example.test');
insert into ids (key, id) values ('clinic_a', public.create_clinic('Clinic A', 'Owner A', false));
insert into ids (key, token) values
  ('invite_doctor', public.create_invite((select id from ids where key = 'clinic_a'),
     'doctor.a@example.test', array['doctor']::public.clinic_role[])),
  ('invite_secretary', public.create_invite((select id from ids where key = 'clinic_a'),
     'secretary.a@example.test', array['secretary']::public.clinic_role[]));
select tests.login('doctor.a@example.test');
select public.accept_invite((select token from ids where key = 'invite_doctor'), 'Doctor A');
select tests.login('secretary.a@example.test');
select public.accept_invite((select token from ids where key = 'invite_secretary'), 'Secretary A');
select tests.login('owner.b@example.test');
insert into ids (key, id) values ('clinic_b', public.create_clinic('Clinic B', 'Owner B', true));

select tests.login('secretary.a@example.test');
insert into ids (key, id) values ('child_1', public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_a'),
  p_first_name => 'Firstchild', p_last_name => 'Sample', p_sex => 'female', p_dob => date '2024-01-15',
  p_guardian_name => 'Testparent Sample', p_guardian_relationship => 'Mother',
  p_guardian_mobile => '+639170000001'));
insert into ids (key, id) values ('child_2', public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_a'),
  p_first_name => 'Secondchild', p_last_name => 'Sample', p_sex => 'male', p_dob => date '2026-06-01',
  p_guardian_name => 'Testparent Sample', p_guardian_relationship => 'Mother',
  p_guardian_mobile => '+639170000001'));
insert into ids (key, id) values ('child_3', public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_a'),
  p_first_name => 'Thirdchild', p_last_name => 'Other', p_sex => 'male', p_dob => date '2023-02-02',
  p_guardian_name => 'Another Parent', p_guardian_relationship => 'Father'));
select tests.login('owner.b@example.test');
insert into ids (key, id) values ('child_b', public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_b'),
  p_first_name => 'Otherclinic', p_last_name => 'Child', p_sex => 'female', p_dob => date '2025-03-03',
  p_guardian_name => 'Other Parent', p_guardian_relationship => 'Father'));

-- ---------------------------------------------------------------------------
-- A session that has only passed the password step ("aal1").
-- ---------------------------------------------------------------------------
select tests.logout();
create or replace function tests.login_password_only(p_email text) returns void
language plpgsql set search_path = '' as $$
declare v_id uuid := tests.uid(p_email);
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id, 'email', p_email, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

select tests.login_password_only('doctor.a@example.test');
select is((select count(*) from public.patients), 0::bigint,
  'a doctor without the second step cannot read patients');
select is((select count(*) from public.guardians), 0::bigint,
  'a doctor without the second step cannot read guardians');
select throws_ok(
  $$ insert into public.vitals (clinic_id, patient_id, weight_g)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 9000) $$,
  '42501', null, 'a doctor without the second step cannot write clinical data');
select is(public.is_clinic_member((select id from ids where key = 'clinic_a')), false,
  'a doctor without the second step does not count as a member');
select is((select count(*) from public.clinics where id = (select id from ids where key = 'clinic_a')), 1::bigint,
  'they can still see which clinic they belong to, to reach the two-step page');
select is((select count(*) from public.clinic_members where clinic_id = (select id from ids where key = 'clinic_a')), 1::bigint,
  'they see only their own membership row');

select tests.login_password_only('owner.a@example.test');
select is((select count(*) from public.patients), 0::bigint,
  'an owner without the second step cannot read patients');
select is((select count(*) from public.audit_log), 0::bigint,
  'an owner without the second step cannot read the audit log');
select is(public.has_clinic_role((select id from ids where key = 'clinic_a'), array['owner']::public.clinic_role[]), false,
  'an owner without the second step has no owner rights');

select tests.login_password_only('secretary.a@example.test');
select is((select count(*) from public.patients where clinic_id = (select id from ids where key = 'clinic_a')), 3::bigint,
  'a secretary is not required to use two-step sign-in');

select tests.login('doctor.a@example.test');
select is((select count(*) from public.patients where clinic_id = (select id from ids where key = 'clinic_a')), 3::bigint,
  'after the second step the doctor reads patients again');
select tests.login('owner.b@example.test');
select is((select count(*) from public.patients where clinic_id = (select id from ids where key = 'clinic_a')), 0::bigint,
  'the second step never opens another clinic');

-- ---------------------------------------------------------------------------
-- Patient import
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select is(
  public.import_patients((select id from ids where key = 'clinic_a'), '[
    {"firstName":"Importone","lastName":"Fake","sex":"female","dob":"2024-05-05","guardianName":"Import Parent","relationship":"Mother","mobile":"+639170000077"},
    {"firstName":"Importtwo","lastName":"Fake","sex":"male","dob":"2025-06-06","guardianName":"Import Parent","relationship":"Mother","mobile":"+639170000077"},
    {"firstName":"firstchild","lastName":"SAMPLE","sex":"female","dob":"2024-01-15","guardianName":"Testparent Sample","relationship":"Mother"}
  ]'::jsonb),
  '{"imported": 2, "skipped": 1}'::jsonb,
  'a secretary imports new children; one already on file is skipped');
select is((select count(*) from public.guardians where clinic_id = (select id from ids where key = 'clinic_a') and mobile = '+639170000077'), 1::bigint,
  'imported siblings share one guardian record');
select is((select bool_or(reminder_consent) from public.guardians where clinic_id = (select id from ids where key = 'clinic_a') and mobile = '+639170000077'), false,
  'reminder consent is never imported');
select throws_ok(
  $$ select public.import_patients((select id from ids where key = 'clinic_a'), '[
       {"firstName":"Goodrow","lastName":"Fake","sex":"male","dob":"2024-07-07","guardianName":"P","relationship":"Father"},
       {"firstName":"Badrow","lastName":"Fake","sex":"male","dob":"2999-01-01","guardianName":"P","relationship":"Father"}
     ]'::jsonb) $$,
  '22008', null, 'a bad row stops the whole import');
select is((select count(*) from public.patients where clinic_id = (select id from ids where key = 'clinic_a') and first_name = 'Goodrow'), 0::bigint,
  'nothing from a failed import is saved');
select tests.login('owner.a@example.test');
select is((select count(*) from public.audit_log where clinic_id = (select id from ids where key = 'clinic_a') and entity = 'patients' and action = 'create'), 5::bigint,
  'every imported child is in the audit log');
select tests.login('owner.b@example.test');
select throws_ok(
  $$ select public.import_patients((select id from ids where key = 'clinic_a'), '[
       {"firstName":"Fromb","lastName":"Fake","sex":"male","dob":"2024-07-07","guardianName":"P","relationship":"Father"}
     ]'::jsonb) $$,
  null, null, 'Clinic B cannot import into Clinic A');

select * from finish();
rollback;
