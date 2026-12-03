-- M6: immunizations — who may record and verify doses, cross-clinic isolation.
-- All people and vaccine names here are fake.
begin;
select plan(20);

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
-- Who may record what (D1)
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select lives_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source, is_historical, verified_at, verified_by)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'Sample vaccine A', date '2024-03-01', 'given_elsewhere', true, now(),
             (select id from ids where key = 'secretary_a')) $$,
  'a secretary can encode a past dose from the baby book');
select throws_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source, is_historical)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'Sample vaccine A', current_date, 'clinic_stock', false) $$,
  '42501', null, 'a secretary cannot record a dose given in the clinic');
select tests.logout();
select is((select verified_at from public.immunizations where clinic_id = (select id from ids where key = 'clinic_a')), null,
  'a secretary''s entry is unverified even if the client claims otherwise');
select is((select verified_by from public.immunizations where clinic_id = (select id from ids where key = 'clinic_a')), null, 'and has no verifier');

select tests.login('secretary.a@example.test');
update public.immunizations set verified_at = now();
select tests.logout();
select is((select verified_at from public.immunizations where clinic_id = (select id from ids where key = 'clinic_a')), null, 'a secretary cannot verify a dose');

select tests.login('owner.a@example.test');
select throws_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source, is_historical)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'Sample vaccine A', date '2024-03-01', 'given_elsewhere', true) $$,
  '42501', null, 'a non-doctor owner cannot record doses');
select is((select count(*) from public.immunizations), 1::bigint, 'a non-doctor owner can read the record');

select tests.login('doctor.a@example.test');
update public.immunizations set verified_at = '2000-01-01'::timestamptz
  where vaccine_name = 'Sample vaccine A';
select tests.logout();
select is((select verified_by from public.immunizations where vaccine_name = 'Sample vaccine A'),
  (select id from ids where key = 'doctor_a'), 'a doctor can verify it, and the server records who');
select cmp_ok((select verified_at from public.immunizations where vaccine_name = 'Sample vaccine A'),
  '>', now() - interval '1 minute', 'the verification time is set by the server');

select tests.login('doctor.a@example.test');
select lives_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source, is_historical, lot_no)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'Sample vaccine B', (now() at time zone 'Asia/Manila')::date, 'clinic_stock', false, 'LOT-TEST-1') $$,
  'a doctor can record a dose given in the clinic');
select tests.logout();
select is((select given_by from public.immunizations where vaccine_name = 'Sample vaccine B'),
  (select id from ids where key = 'doctor_a'), 'the giver of a clinic dose is the doctor who recorded it');
select isnt((select verified_at from public.immunizations where vaccine_name = 'Sample vaccine B'), null,
  'a doctor''s own entry is verified');

select tests.login('doctor.a@example.test');
select throws_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'Sample vaccine C', current_date + 10, 'clinic_stock') $$,
  '23514', null, 'a dose cannot be dated in the future');
select throws_ok(
  $$ update public.immunizations set patient_id = (select id from ids where key = 'child_2') $$,
  '42501', null, 'a dose cannot be moved to another child');
select throws_ok($$ delete from public.immunizations $$, '42501', null, 'doses cannot be hard-deleted');

-- A dose recorded in a visit freezes when the visit is locked.
insert into ids (key, id) values ('visit_1', public.start_visit((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'vaccine_only', '{"sections": []}'::jsonb));
insert into public.immunizations (clinic_id, patient_id, visit_id, vaccine_name, given_on, source)
  values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), (select id from ids where key = 'visit_1'), 'Sample vaccine D',
          (now() at time zone 'Asia/Manila')::date, 'clinic_stock');
update public.visits set status = 'locked' where id = (select id from ids where key = 'visit_1');
select throws_ok(
  $$ update public.immunizations set lot_no = 'CHANGED' where vaccine_name = 'Sample vaccine D' $$,
  '42501', null, 'a dose in a locked visit cannot be changed');

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation
-- ---------------------------------------------------------------------------
select tests.login('owner.b@example.test');
select is((select count(*) from public.immunizations), 0::bigint,
  'Clinic B cannot read Clinic A''s immunizations');
select throws_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source, is_historical)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'From B', date '2024-03-01', 'given_elsewhere', true) $$,
  '42501', null, 'Clinic B cannot write into Clinic A');
select throws_ok(
  $$ insert into public.immunizations (clinic_id, patient_id, vaccine_name, given_on, source, is_historical)
     values ((select id from ids where key = 'clinic_b'), (select id from ids where key = 'child_1'), 'From B', date '2024-03-01', 'given_elsewhere', true) $$,
  '23503', null, 'Clinic B cannot record a dose for Clinic A''s patient');
update public.immunizations set notes = 'hacked';
select tests.logout();
select is((select count(*) from public.immunizations where notes = 'hacked'), 0::bigint,
  'Clinic B''s update of Clinic A''s immunizations changed nothing');

select * from finish();
rollback;
