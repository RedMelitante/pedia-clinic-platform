-- M3: appointments and queue — cross-clinic isolation, sibling booking, queue rules.
-- All people here are fake.
begin;
select plan(26);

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
-- Booking siblings together (PRD 3.3)
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
insert into ids (key, id) values ('group_1', public.book_appointments(
  (select id from ids where key = 'clinic_a'),
  (select id from ids where key = 'doctor_a'),
  array[(select id from ids where key = 'child_1'), (select id from ids where key = 'child_2')],
  now() + interval '1 day', 20, 'well_child', 'Booked together'));

select is((select count(*) from public.appointments
           where booking_group_id = (select id from ids where key = 'group_1')),
  2::bigint, 'booking two siblings at the same time is one action');
select is((select count(distinct starts_at) from public.appointments), 1::bigint,
  'the siblings share the same time slot');
select is((select count(*) from public.audit_log where entity = 'appointments' and action = 'create'),
  0::bigint, 'a secretary cannot read the audit log (rows are still written)');

select throws_ok(
  $$ select public.book_appointments(
       (select id from ids where key = 'clinic_a'), (select id from ids where key = 'secretary_a'),
       array[(select id from ids where key = 'child_1')], now() + interval '2 days', 20, 'sick') $$,
  '23514', null, 'an appointment cannot be booked with someone who is not a doctor of the clinic');
select throws_ok(
  $$ select public.book_appointments(
       (select id from ids where key = 'clinic_a'), (select id from ids where key = 'owner_b'),
       array[(select id from ids where key = 'child_1')], now() + interval '2 days', 20, 'sick') $$,
  '23514', null, 'an appointment cannot be booked with another clinic''s doctor');
select throws_ok(
  $$ select public.book_appointments(
       (select id from ids where key = 'clinic_a'), (select id from ids where key = 'doctor_a'),
       array[(select id from ids where key = 'child_b')], now() + interval '2 days', 20, 'sick') $$,
  '23503', null, 'another clinic''s patient cannot be booked into this clinic');
select throws_ok(
  $$ select public.book_appointments(
       (select id from ids where key = 'clinic_a'), (select id from ids where key = 'doctor_a'),
       array[(select id from ids where key = 'child_1')], now() + interval '2 days', 0, 'sick') $$,
  '22023', null, 'a zero-minute appointment is rejected');

-- ---------------------------------------------------------------------------
-- Queue
-- ---------------------------------------------------------------------------
insert into ids (key, id) values ('q1', public.add_to_queue(
  (select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'),
  'well_child', (select id from ids where key = 'doctor_a'),
  (select id from public.appointments where patient_id = (select id from ids where key = 'child_1'))));
insert into ids (key, id) values ('q2', public.add_to_queue(
  (select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_2'), 'sick'));

select is((select array_agg(position order by position) from public.queue_entries),
  array[1, 2], 'queue numbers are given in arrival order');
select is((select status from public.appointments
           where patient_id = (select id from ids where key = 'child_1')),
  'arrived'::public.appointment_status, 'arriving for a booked appointment marks it as arrived');
select is((select queue_date from public.queue_entries where id = (select id from ids where key = 'q1')),
  (now() at time zone 'Asia/Manila')::date, 'the queue day is the clinic''s Manila date');
select throws_ok(
  $$ select public.add_to_queue((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_1'), 'sick') $$,
  '23505', null, 'a child cannot be in the active queue twice on the same day');

select tests.login('doctor.a@example.test');
update public.queue_entries set status = 'with_doctor' where id = (select id from ids where key = 'q1');
select isnt((select started_at from public.queue_entries where id = (select id from ids where key = 'q1')),
  null, 'moving a child to "with doctor" stamps the start time');
update public.queue_entries set status = 'finished' where id = (select id from ids where key = 'q1');
select isnt((select finished_at from public.queue_entries where id = (select id from ids where key = 'q1')),
  null, 'finishing stamps the finish time');
select lives_ok(
  $$ select public.add_to_queue((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_1'), 'follow_up') $$,
  'a child who has finished can be queued again the same day');
select throws_ok($$ delete from public.queue_entries $$, '42501', null,
  'queue entries cannot be hard-deleted');
select throws_ok($$ delete from public.appointments $$, '42501', null,
  'appointments cannot be hard-deleted');

select tests.login('owner.a@example.test');
select lives_ok(
  $$ update public.appointments set status = 'cancelled'
     where patient_id = (select id from ids where key = 'child_2') $$,
  'a non-doctor owner can manage scheduling (it is not a clinical record)');

-- Finishing an arrival's queue entry completes its appointment.
select tests.login('secretary.a@example.test');
select public.book_appointments(
  (select id from ids where key = 'clinic_a'), (select id from ids where key = 'doctor_a'),
  array[(select id from ids where key = 'child_3')], now() + interval '1 hour', 15, 'follow_up');
insert into ids (key, id) values ('q_appt', public.add_to_queue(
  (select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_3'), 'follow_up',
  (select id from ids where key = 'doctor_a'),
  (select id from public.appointments where patient_id = (select id from ids where key = 'child_3'))));
select is((select status::text from public.appointments
           where patient_id = (select id from ids where key = 'child_3')), 'arrived',
  'adding a booked child to the queue marks the appointment as arrived');
update public.queue_entries set status = 'finished' where id = (select id from ids where key = 'q_appt');
select is((select status::text from public.appointments
           where patient_id = (select id from ids where key = 'child_3')), 'completed',
  'finishing the queue entry completes the appointment');
select tests.logout();

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation
-- ---------------------------------------------------------------------------
select tests.login('owner.b@example.test');
select is((select count(*) from public.appointments), 0::bigint,
  'Clinic B cannot read Clinic A''s appointments');
select is((select count(*) from public.queue_entries), 0::bigint,
  'Clinic B cannot read Clinic A''s queue');
select throws_ok(
  $$ select public.book_appointments(
       (select id from ids where key = 'clinic_a'), (select id from ids where key = 'doctor_a'),
       array[(select id from ids where key = 'child_1')], now() + interval '2 days', 20, 'sick') $$,
  '42501', null, 'Clinic B cannot book into Clinic A');
select throws_ok(
  $$ select public.add_to_queue((select id from ids where key = 'clinic_a'),
       (select id from ids where key = 'child_2'), 'sick') $$,
  '42501', null, 'Clinic B cannot add to Clinic A''s queue');
select throws_ok(
  $$ select public.add_to_queue((select id from ids where key = 'clinic_b'),
       (select id from ids where key = 'child_1'), 'sick') $$,
  '23503', null, 'Clinic B cannot queue Clinic A''s patient in its own queue');

update public.appointments set notes = 'hacked';
update public.queue_entries set status = 'cancelled';
select tests.logout();
select is((select count(*) from public.appointments where notes = 'hacked'), 0::bigint,
  'Clinic B''s update of Clinic A''s appointments changed nothing');
select is((select count(*) from public.queue_entries
  where status = 'cancelled' and clinic_id = (select id from ids where key = 'clinic_a')), 0::bigint,
  'Clinic B''s update of Clinic A''s queue changed nothing');

select * from finish();
rollback;
