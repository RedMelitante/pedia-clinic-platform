-- M4: visits, vitals, diagnoses, addenda, templates — roles, locking, cross-clinic isolation.
-- All people and all text here are fake.
begin;
select plan(42);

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
-- Vitals: doctor and secretary may record; a non-doctor owner may not (D1)
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select lives_ok(
  $$ insert into public.vitals (clinic_id, patient_id, weight_g, temp_c)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 9800, 36.8) $$,
  'a secretary can record vitals before the visit starts');
select throws_ok(
  $$ insert into public.vitals (clinic_id, patient_id)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1')) $$,
  '23514', null, 'vitals with no measurement are rejected');
select throws_ok(
  $$ insert into public.vitals (clinic_id, patient_id, weight_g)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 98) $$,
  '23514', null, 'an obvious typing mistake in weight is rejected');
select throws_ok(
  $$ select public.start_visit((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_1'), 'sick', '{"sections": []}'::jsonb) $$,
  '23514', null, 'a secretary cannot start a visit');

select tests.login('owner.a@example.test');
select throws_ok(
  $$ insert into public.vitals (clinic_id, patient_id, weight_g)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 9800) $$,
  '42501', null, 'a non-doctor owner cannot record vitals');
select throws_ok(
  $$ select public.start_visit((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_1'), 'sick', '{"sections": []}'::jsonb) $$,
  '23514', null, 'a non-doctor owner cannot start a visit');

-- ---------------------------------------------------------------------------
-- Visit: start, write, lock, addendum
-- ---------------------------------------------------------------------------
select tests.login('doctor.a@example.test');
insert into ids (key, id) values ('visit_1', public.start_visit(
  (select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'sick',
  '{"sections": [{"key": "history", "label": "History", "text": ""}]}'::jsonb));
select is((select doctor_id from public.visits where id = (select id from ids where key = 'visit_1')),
  (select id from ids where key = 'doctor_a'), 'the visit belongs to the doctor who started it');
select is((select visit_id from public.vitals where patient_id = (select id from ids where key = 'child_1')),
  (select id from ids where key = 'visit_1'), 'vitals taken earlier today are attached to the new visit');
select is(
  public.start_visit((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'),
    'well_child', '{"sections": []}'::jsonb),
  (select id from ids where key = 'visit_1'), 'starting again returns the open visit instead of a second one');
select lives_ok(
  $$ update public.visits set note = '{"sections": [{"key": "history", "label": "History", "text": "Sample note text"}]}'::jsonb
     where id = (select id from ids where key = 'visit_1') $$,
  'the doctor can write the note while the visit is open');
select lives_ok(
  $$ insert into public.diagnoses (clinic_id, visit_id, description, is_primary)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'visit_1'), 'Sample diagnosis text', true) $$,
  'the doctor can add a diagnosis');
select throws_ok(
  $$ insert into public.visit_addenda (clinic_id, visit_id, body)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'visit_1'), 'Too early') $$,
  '23514', null, 'an addendum cannot be added while the visit is still open');

select tests.login('secretary.a@example.test');
select is((select count(*) from public.visits), 1::bigint, 'a secretary can read visits');
update public.visits set note = '{"sections": []}'::jsonb;
select throws_ok(
  $$ insert into public.diagnoses (clinic_id, visit_id, description)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'visit_1'), 'Secretary diagnosis') $$,
  '42501', null, 'a secretary cannot add a diagnosis');
select tests.logout();
select is((select note -> 'sections' -> 0 ->> 'text' from public.visits where id = (select id from ids where key = 'visit_1')),
  'Sample note text', 'a secretary''s attempt to change the note changed nothing');

select tests.login('doctor.a@example.test');
update public.visits set status = 'locked' where id = (select id from ids where key = 'visit_1');
select isnt((select locked_at from public.visits where id = (select id from ids where key = 'visit_1')), null,
  'locking stamps the time');
select is((select locked_by from public.visits where id = (select id from ids where key = 'visit_1')),
  (select id from ids where key = 'doctor_a'), 'locking stamps who locked it');
select throws_ok(
  $$ update public.visits set note = '{"sections": []}'::jsonb where id = (select id from ids where key = 'visit_1') $$,
  '42501', null, 'a locked visit note cannot be changed');
select throws_ok(
  $$ update public.visits set status = 'open' where id = (select id from ids where key = 'visit_1') $$,
  '42501', null, 'a locked visit cannot be reopened');
select throws_ok(
  $$ update public.vitals set weight_g = 12000 where visit_id = (select id from ids where key = 'visit_1') $$,
  '42501', null, 'vitals of a locked visit cannot be changed');
select throws_ok(
  $$ insert into public.diagnoses (clinic_id, visit_id, description)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'visit_1'), 'Late diagnosis') $$,
  '42501', null, 'a diagnosis cannot be added to a locked visit');
select throws_ok(
  $$ update public.diagnoses set deleted_at = now() where visit_id = (select id from ids where key = 'visit_1') $$,
  '42501', null, 'a diagnosis of a locked visit cannot be removed');
select lives_ok(
  $$ insert into public.visit_addenda (clinic_id, visit_id, body, author_id)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'visit_1'), 'Sample addendum',
             (select id from ids where key = 'owner_a')) $$,
  'the doctor can add an addendum to a locked visit');
select is((select author_id from public.visit_addenda), (select id from ids where key = 'doctor_a'),
  'the addendum author is set by the server, not the client');
select throws_ok(
  $$ update public.visit_addenda set body = 'changed' $$, '42501', null, 'addenda cannot be edited');
select throws_ok(
  $$ delete from public.visit_addenda $$, '42501', null, 'addenda cannot be deleted');
select throws_ok(
  $$ delete from public.visits $$, '42501', null, 'visits cannot be hard-deleted');
select throws_ok(
  $$ delete from public.vitals $$, '42501', null, 'vitals cannot be hard-deleted');

-- Templates: doctors edit, others read.
select lives_ok(
  $$ insert into public.visit_templates (clinic_id, visit_type, sections)
     values ((select id from ids where key = 'clinic_a'), 'sick', '[{"key": "s1", "label": "Sample heading"}]'::jsonb) $$,
  'a doctor can save the clinic''s visit template');
select tests.login('secretary.a@example.test');
select throws_ok(
  $$ insert into public.visit_templates (clinic_id, visit_type, sections)
     values ((select id from ids where key = 'clinic_a'), 'well_child', '[{"key": "s1", "label": "Sample heading"}]'::jsonb) $$,
  '42501', null, 'a secretary cannot change visit templates');

-- A visit's vitals must be the same child's.
select throws_ok(
  $$ insert into public.vitals (clinic_id, patient_id, visit_id, weight_g)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_2'),
             (select id from ids where key = 'visit_1'), 5000) $$,
  null, null, 'vitals cannot be attached to another child''s visit');

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation
-- ---------------------------------------------------------------------------
select tests.login('owner.b@example.test');
select is((select count(*) from public.visits), 0::bigint, 'Clinic B cannot read Clinic A''s visits');
select is((select count(*) from public.vitals), 0::bigint, 'Clinic B cannot read Clinic A''s vitals');
select is((select count(*) from public.diagnoses), 0::bigint, 'Clinic B cannot read Clinic A''s diagnoses');
select is((select count(*) from public.visit_addenda), 0::bigint, 'Clinic B cannot read Clinic A''s addenda');
select is((select count(*) from public.visit_templates), 0::bigint, 'Clinic B cannot read Clinic A''s templates');
select throws_ok(
  $$ select public.start_visit((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_2'), 'sick', '{"sections": []}'::jsonb) $$,
  '23514', null, 'Clinic B''s doctor cannot start a visit in Clinic A');
select throws_ok(
  $$ select public.start_visit((select id from ids where key = 'clinic_b'),
       (select id from ids where key = 'child_2'), 'sick', '{"sections": []}'::jsonb) $$,
  '23503', null, 'Clinic B cannot open a visit for Clinic A''s patient');
select throws_ok(
  $$ insert into public.vitals (clinic_id, patient_id, weight_g)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_2'), 5000) $$,
  '42501', null, 'Clinic B cannot write vitals into Clinic A');
select throws_ok(
  $$ insert into public.visit_addenda (clinic_id, visit_id, body)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'visit_1'), 'From B') $$,
  '42501', null, 'Clinic B cannot add an addendum in Clinic A');
select throws_ok(
  $$ insert into public.diagnoses (clinic_id, visit_id, description)
     values ((select id from ids where key = 'clinic_b'), (select id from ids where key = 'visit_1'), 'From B') $$,
  null, null, 'Clinic B cannot attach a diagnosis to Clinic A''s visit');
update public.visit_templates set sections = '[{"key": "x", "label": "hacked"}]'::jsonb;
select tests.logout();
select is((select count(*) from public.visit_templates where sections::text like '%hacked%'), 0::bigint,
  'Clinic B''s update of Clinic A''s templates changed nothing');

select * from finish();
rollback;
