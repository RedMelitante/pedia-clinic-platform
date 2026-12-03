-- M7: prescriptions, favourites, certificates, attachments — roles, freezing, isolation.
-- All people, drugs and wording here are fake.
begin;
select plan(37);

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
-- Prescriptions: doctor only, PRC number required, frozen once final
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select throws_ok(
  $$ insert into public.prescriptions (clinic_id, patient_id) values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1')) $$,
  '42501', null, 'a secretary cannot write a prescription');
select tests.login('owner.a@example.test');
select throws_ok(
  $$ insert into public.prescriptions (clinic_id, patient_id) values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1')) $$,
  '42501', null, 'a non-doctor owner cannot write a prescription');

select tests.login('doctor.a@example.test');
with created as (
  insert into public.prescriptions (clinic_id, patient_id, status, doctor_id)
  values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'final', (select id from ids where key = 'owner_a'))
  returning id
)
insert into ids (key, id) select 'rx_1', id from created;
select is((select status::text from public.prescriptions where id = (select id from ids where key = 'rx_1')), 'draft',
  'a new prescription always starts as a draft');
select is((select doctor_id from public.prescriptions where id = (select id from ids where key = 'rx_1')),
  (select id from ids where key = 'doctor_a'), 'the prescriber is the signed-in doctor, set by the server');
select throws_ok(
  $$ update public.prescriptions set status = 'final' where id = (select id from ids where key = 'rx_1') $$,
  '23514', null, 'a prescription cannot be finalised without the doctor''s PRC number');
insert into public.doctor_profiles (user_id, full_name, prc_no)
  values ((select id from ids where key = 'doctor_a'), 'Doctor A', 'TEST-PRC-0001');
select throws_ok(
  $$ update public.prescriptions set status = 'final' where id = (select id from ids where key = 'rx_1') $$,
  '23514', null, 'a prescription cannot be finalised with no items');
select lives_ok(
  $$ insert into public.prescription_items (clinic_id, prescription_id, generic_name, dose)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'rx_1'), 'Sample generic', 'Sample dose') $$,
  'the doctor can add an item to a draft');
select lives_ok(
  $$ update public.prescriptions set status = 'final' where id = (select id from ids where key = 'rx_1') $$,
  'the doctor can finalise it once the PRC number and an item exist');
select isnt((select finalized_at from public.prescriptions where id = (select id from ids where key = 'rx_1')), null, 'finalising stamps the time');
select throws_ok(
  $$ insert into public.prescription_items (clinic_id, prescription_id, generic_name)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'rx_1'), 'Late item') $$,
  '42501', null, 'items cannot be added to a final prescription');
select throws_ok(
  $$ update public.prescription_items set dose = 'Changed' where prescription_id = (select id from ids where key = 'rx_1') $$,
  '42501', null, 'items of a final prescription cannot be changed');
select throws_ok(
  $$ update public.prescriptions set status = 'draft' where id = (select id from ids where key = 'rx_1') $$,
  '42501', null, 'a final prescription cannot go back to draft');
select lives_ok(
  $$ update public.prescriptions set printed_at = now() where id = (select id from ids where key = 'rx_1') $$,
  'printing a final prescription can be recorded');
select lives_ok(
  $$ update public.prescriptions set status = 'void' where id = (select id from ids where key = 'rx_1') $$,
  'a final prescription can be voided');
select throws_ok(
  $$ update public.prescriptions set status = 'final' where id = (select id from ids where key = 'rx_1') $$,
  '42501', null, 'a void prescription stays void');
select throws_ok($$ delete from public.prescriptions $$, '42501', null, 'prescriptions cannot be hard-deleted');

-- Favourites are private to the doctor.
select lives_ok(
  $$ insert into public.prescription_favourites (clinic_id, generic_name) values ((select id from ids where key = 'clinic_a'), 'Sample favourite') $$,
  'a doctor can save a favourite');
select tests.login('owner.a@example.test');
select is((select count(*) from public.prescription_favourites), 0::bigint,
  'another member of the same clinic cannot see the doctor''s favourites');

-- ---------------------------------------------------------------------------
-- Certificates and attachments
-- ---------------------------------------------------------------------------
-- Even a secretary who holds a licence elsewhere cannot issue a certificate here.
select tests.logout();
insert into public.doctor_profiles (user_id, full_name, prc_no)
  values ((select id from ids where key = 'secretary_a'), 'Secretary A', 'TEST-PRC-0002');
select tests.login('secretary.a@example.test');
select throws_ok(
  $$ insert into public.documents (clinic_id, patient_id, type, title, body)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'med_cert', 'Medical certificate', 'Sample wording') $$,
  '42501', null, 'a secretary cannot issue a certificate');
select lives_ok(
  $$ insert into public.documents (clinic_id, patient_id, type, title, file_path, file_mime, file_size)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'attachment', 'Sample lab result',
             (select id from ids where key = 'clinic_a')::text || '/' || (select id from ids where key = 'child_1')::text || '/sample.pdf', 'application/pdf', 1234) $$,
  'a secretary can add an attachment');
select throws_ok(
  $$ insert into public.documents (clinic_id, patient_id, type, title, file_path)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'attachment', 'Wrong folder',
             (select id from ids where key = 'clinic_b')::text || '/' || (select id from ids where key = 'child_1')::text || '/x.pdf') $$,
  '23514', null, 'an attachment must point into its own patient''s folder');
select throws_ok(
  $$ insert into public.documents (clinic_id, patient_id, type, title)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'attachment', 'No file') $$,
  '23514', null, 'an attachment needs a file');

select tests.login('doctor.a@example.test');
select lives_ok(
  $$ insert into public.documents (clinic_id, patient_id, type, title, body)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'med_cert', 'Medical certificate', 'Sample wording') $$,
  'a doctor with a PRC number can issue a certificate');
select throws_ok(
  $$ update public.documents set body = 'Changed wording' where type = 'med_cert' $$,
  '42501', null, 'an issued certificate cannot be edited');
select lives_ok(
  $$ update public.documents set printed_at = now() where type = 'med_cert' $$,
  'printing a certificate can be recorded');
select throws_ok($$ delete from public.documents $$, '42501', null, 'documents cannot be hard-deleted');
select lives_ok(
  $$ insert into public.document_templates (clinic_id, type, body) values ((select id from ids where key = 'clinic_a'), 'med_cert', 'Sample template') $$,
  'a doctor can save the clinic''s certificate wording');

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation
-- ---------------------------------------------------------------------------
select tests.login('owner.b@example.test');
select is((select count(*) from public.prescriptions), 0::bigint, 'Clinic B cannot read Clinic A''s prescriptions');
select is((select count(*) from public.prescription_items), 0::bigint, 'Clinic B cannot read Clinic A''s prescription items');
select is((select count(*) from public.documents), 0::bigint, 'Clinic B cannot read Clinic A''s documents');
select is((select count(*) from public.document_templates), 0::bigint, 'Clinic B cannot read Clinic A''s certificate wording');
select is((select count(*) from public.prescription_favourites), 0::bigint, 'Clinic B cannot read Clinic A''s favourites');
select throws_ok(
  $$ insert into public.prescriptions (clinic_id, patient_id) values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1')) $$,
  '42501', null, 'Clinic B''s doctor cannot prescribe in Clinic A');
select throws_ok(
  $$ insert into public.prescriptions (clinic_id, patient_id)
     values ((select id from ids where key = 'clinic_b'), (select id from ids where key = 'child_1')) $$,
  '23503', null, 'Clinic B cannot prescribe for Clinic A''s patient');
select throws_ok(
  $$ insert into public.documents (clinic_id, patient_id, type, title, file_path)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'attachment', 'From B', (select id from ids where key = 'clinic_a')::text || '/' || (select id from ids where key = 'child_1')::text || '/b.pdf') $$,
  '42501', null, 'Clinic B cannot add documents in Clinic A');
select is(public.is_clinic_member(public.attachment_clinic((select id from ids where key = 'clinic_a')::text || '/x/y.pdf')), false,
  'Clinic B is not allowed to read files under Clinic A''s folder');
select is(public.attachment_clinic('not-a-uuid/x.pdf'), null, 'a malformed file path gives no clinic');

select * from finish();
rollback;
