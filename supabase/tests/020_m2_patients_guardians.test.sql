-- M2: patients and guardians — cross-clinic isolation, role rules, sibling reuse,
-- consent stamping and search. All people here are fake.
begin;
select plan(31);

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

-- ---------------------------------------------------------------------------
-- Registration and sibling reuse (secretary)
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
insert into ids (key, id) values ('child_1', public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_a'),
  p_first_name => 'Testchild', p_last_name => 'Sample', p_sex => 'female', p_dob => date '2024-01-15',
  p_guardian_name => 'Testparent Sample', p_guardian_relationship => 'Mother',
  p_guardian_mobile => '+639170000001', p_reminder_consent => true));
insert into ids (key, id) values ('child_2', public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_a'),
  p_first_name => 'Secondchild', p_last_name => 'Sample', p_sex => 'male', p_dob => date '2026-06-01',
  p_guardian_name => 'Different Spelling', p_guardian_relationship => 'Mother',
  p_guardian_mobile => '+639170000001'));

select is((select count(*) from public.patients), 2::bigint, 'a secretary can register patients');
select is((select count(*) from public.guardians), 1::bigint,
  'registering a sibling reuses the existing guardian instead of creating a duplicate');
select is((select count(*) from public.patient_guardians where is_primary), 2::bigint,
  'both siblings are linked to the shared guardian as primary');
select is((select full_name from public.guardians), 'Testparent Sample',
  'the existing guardian record is kept as it was');
select is((select consent_recorded_by from public.guardians),
  (select id from ids where key = 'secretary_a'),
  'reminder consent records who captured it');
select isnt((select consent_recorded_at from public.guardians), null,
  'reminder consent records when it was captured');

update public.guardians
set consent_recorded_by = (select id from ids where key = 'owner_a'),
    consent_recorded_at = '2000-01-01T00:00:00Z';
select is((select consent_recorded_by from public.guardians),
  (select id from ids where key = 'secretary_a'),
  'the consent stamp cannot be forged by the client');

select throws_ok(
  $$ select public.register_patient(
       p_clinic_id => (select id from ids where key = 'clinic_a'),
       p_first_name => 'Future', p_last_name => 'Baby', p_sex => 'male',
       p_dob => (now() + interval '3 days')::date,
       p_guardian_name => 'Someone', p_guardian_relationship => 'Father') $$,
  '22008', null, 'a date of birth in the future is rejected');
select throws_ok(
  $$ delete from public.patients $$, '42501', null, 'patients cannot be hard-deleted');
select throws_ok(
  $$ update public.patients set clinic_id = (select id from ids where key = 'clinic_b') $$,
  '42501', null, 'a patient cannot be moved to another clinic');

-- ---------------------------------------------------------------------------
-- Search (PRD 3.2)
-- ---------------------------------------------------------------------------
select is((select count(*) from public.search_patients((select id from ids where key = 'clinic_a'), 'testchild')),
  1::bigint, 'search finds a child by first name, ignoring case');
select is((select count(*) from public.search_patients((select id from ids where key = 'clinic_a'), 'Sample')),
  2::bigint, 'search finds siblings by family name');
select is((select count(*) from public.search_patients((select id from ids where key = 'clinic_a'), 'testparent')),
  2::bigint, 'search finds children by guardian name');
select is((select count(*) from public.search_patients((select id from ids where key = 'clinic_a'), '0917 000 0001')),
  2::bigint, 'search finds children by guardian mobile typed the local way');
select is((select count(*) from public.search_patients((select id from ids where key = 'clinic_a'), 'nobody-here')),
  0::bigint, 'search returns nothing for an unknown name');

-- ---------------------------------------------------------------------------
-- Role rules inside Clinic A (docs/DECISIONS.md D1)
-- ---------------------------------------------------------------------------
select tests.login('owner.a@example.test');
select is((select count(*) from public.patients), 2::bigint, 'a non-doctor owner can read patients');
select throws_ok(
  $$ select public.register_patient(
       p_clinic_id => (select id from ids where key = 'clinic_a'),
       p_first_name => 'Owner', p_last_name => 'Made', p_sex => 'male', p_dob => date '2025-01-01',
       p_guardian_name => 'Someone', p_guardian_relationship => 'Father') $$,
  '42501', null, 'a non-doctor owner cannot register patients');
update public.patients set notes = 'changed by owner';
select tests.logout();
select is((select count(*) from public.patients where notes is not null), 0::bigint,
  'a non-doctor owner cannot edit patients');

select tests.login('doctor.a@example.test');
select lives_ok(
  $$ update public.patients set allergies = '["Sample allergen"]'::jsonb
     where id = (select id from ids where key = 'child_1') $$,
  'a doctor can edit a patient');
select lives_ok(
  $$ select public.link_guardian((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_1'), 'Testfather Sample', 'Father', '+639170000002') $$,
  'a doctor can add a second guardian');
select is((select count(*) from public.patient_guardians
           where patient_id = (select id from ids where key = 'child_1')),
  2::bigint, 'the child now has two guardians');
select is((select count(*) from public.patient_guardians
           where patient_id = (select id from ids where key = 'child_1') and is_primary),
  1::bigint, 'only one guardian is primary');

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation: Clinic B's owner-doctor against Clinic A's rows
-- ---------------------------------------------------------------------------
select tests.login('owner.b@example.test');
select is((select count(*) from public.patients), 0::bigint, 'Clinic B cannot read Clinic A''s patients');
select is((select count(*) from public.guardians), 0::bigint, 'Clinic B cannot read Clinic A''s guardians');
select is((select count(*) from public.patient_guardians), 0::bigint,
  'Clinic B cannot read Clinic A''s patient-guardian links');
select is((select count(*) from public.search_patients((select id from ids where key = 'clinic_a'), 'Sample')),
  0::bigint, 'Clinic B cannot search Clinic A''s patients');
select throws_ok(
  $$ select public.register_patient(
       p_clinic_id => (select id from ids where key = 'clinic_a'),
       p_first_name => 'Intruder', p_last_name => 'Row', p_sex => 'male', p_dob => date '2025-01-01',
       p_guardian_name => 'Someone', p_guardian_relationship => 'Father') $$,
  '42501', null, 'Clinic B cannot register a patient into Clinic A');
select throws_ok(
  $$ select public.link_guardian((select id from ids where key = 'clinic_b'),
       (select id from ids where key = 'child_1'), 'Intruder Guardian', 'Uncle', '+639170000009') $$,
  '23503', null, 'Clinic B cannot attach its own guardian to Clinic A''s patient');

update public.patients set first_name = 'Hacked';
update public.guardians set mobile = '+639179999999', reminder_consent = false;
select tests.logout();
select is((select count(*) from public.patients where first_name = 'Hacked'), 0::bigint,
  'Clinic B''s update of Clinic A''s patients changed nothing');
select is((select count(*) from public.guardians where mobile = '+639179999999'), 0::bigint,
  'Clinic B''s update of Clinic A''s guardians changed nothing');

-- The same mobile number in another clinic is a separate guardian record (D4).
select tests.login('owner.b@example.test');
select public.register_patient(
  p_clinic_id => (select id from ids where key = 'clinic_b'),
  p_first_name => 'Otherclinic', p_last_name => 'Child', p_sex => 'female', p_dob => date '2025-03-03',
  p_guardian_name => 'Testparent Sample', p_guardian_relationship => 'Mother',
  p_guardian_mobile => '+639170000001');
select tests.logout();
select is((select count(*) from public.guardians where mobile = '+639170000001'
  and clinic_id in (select id from ids where key in ('clinic_a', 'clinic_b'))), 2::bigint,
  'the same family at two clinics is two separate guardian records');

select * from finish();
rollback;
