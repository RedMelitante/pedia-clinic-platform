-- M8: billing, reminders, message log — isolation, roles, money rules, consent.
-- All people, prices and numbers here are fake.
begin;
select plan(38);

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
-- Price list and HMO list
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select throws_ok(
  $$ insert into public.price_items (clinic_id, name, price_centavos) values ((select id from ids where key = 'clinic_a'), 'Sample consult', 50000) $$,
  '42501', null, 'a secretary cannot change the price list');
select lives_ok(
  $$ insert into public.hmos (clinic_id, name) values ((select id from ids where key = 'clinic_a'), 'Sample HMO') $$,
  'a secretary can add an HMO');
select throws_ok(
  $$ insert into public.hmos (clinic_id, name) values ((select id from ids where key = 'clinic_a'), ' sample hmo ') $$,
  '23505', null, 'the same HMO cannot be listed twice');
select tests.login('doctor.a@example.test');
select throws_ok(
  $$ insert into public.hmos (clinic_id, name) values ((select id from ids where key = 'clinic_a'), 'Doctor HMO') $$,
  '42501', null, 'a doctor who is not the owner cannot edit the HMO list');
select tests.login('owner.a@example.test');
select lives_ok(
  $$ insert into public.price_items (clinic_id, name, category, price_centavos) values ((select id from ids where key = 'clinic_a'), 'Sample consult', 'consult', 50000) $$,
  'the owner can add a price');
select throws_ok(
  $$ insert into public.price_items (clinic_id, name, price_centavos) values ((select id from ids where key = 'clinic_a'), 'Negative', -1) $$,
  '23514', null, 'a price cannot be negative');
insert into ids (key, id) select 'price_1', id from public.price_items where clinic_id = (select id from ids where key = 'clinic_a');
insert into ids (key, id) select 'hmo_1', id from public.hmos where clinic_id = (select id from ids where key = 'clinic_a');

-- ---------------------------------------------------------------------------
-- Charges
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select lives_ok(
  $$ insert into public.charges (clinic_id, patient_id, price_item_id, description, quantity, unit_centavos, billed_on)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), (select id from ids where key = 'price_1'), 'Sample consult', 2, 50000, date '2026-12-03') $$,
  'a secretary can record a charge');
select is((select amount_centavos from public.charges where clinic_id = (select id from ids where key = 'clinic_a')), 100000::bigint,
  'the line total is quantity times unit price, in centavos');
select is((select created_by from public.charges where clinic_id = (select id from ids where key = 'clinic_a')), (select id from ids where key = 'secretary_a'),
  'the server stamps who recorded the charge');
select throws_ok(
  $$ update public.charges set unit_centavos = 1 where clinic_id = (select id from ids where key = 'clinic_a') $$,
  '42501', null, 'a charge cannot be edited');
select throws_ok(
  $$ update public.charges set deleted_at = now() where clinic_id = (select id from ids where key = 'clinic_a') $$,
  '23514', null, 'voiding a charge needs a reason');
select throws_ok(
  $$ delete from public.charges where clinic_id = (select id from ids where key = 'clinic_a') $$,
  '42501', null, 'a charge cannot be deleted');
select lives_ok(
  $$ update public.charges set deleted_at = now(), void_reason = 'Entered twice' where clinic_id = (select id from ids where key = 'clinic_a') $$,
  'a charge can be voided with a reason');
select is((select voided_by from public.charges where clinic_id = (select id from ids where key = 'clinic_a')), (select id from ids where key = 'secretary_a'),
  'the server stamps who voided it');
select throws_ok(
  $$ update public.charges set void_reason = 'Changed my mind' where clinic_id = (select id from ids where key = 'clinic_a') $$,
  '42501', null, 'a voided charge cannot change again');
select throws_ok(
  $$ insert into public.charges (clinic_id, patient_id, description, unit_centavos, billed_on)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_b'), 'Wrong clinic', 100, date '2026-12-03') $$,
  '23503', null, 'a charge cannot point at another clinic''s patient');

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.payments (clinic_id, patient_id, method, amount_centavos, reference, paid_on, received_by)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'gcash', 50000, 'REF-TEST-1', date '2026-12-03', (select id from ids where key = 'owner_a')) $$,
  'a secretary can record a GCash payment');
select is((select received_by from public.payments where clinic_id = (select id from ids where key = 'clinic_a')), (select id from ids where key = 'secretary_a'),
  'the server decides who received the payment');
select throws_ok(
  $$ insert into public.payments (clinic_id, patient_id, method, amount_centavos, paid_on)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'cash', 0, date '2026-12-03') $$,
  '23514', null, 'a payment must be more than zero');
select throws_ok(
  $$ insert into public.payments (clinic_id, patient_id, method, amount_centavos, paid_on, hmo_name)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'hmo', 50000, date '2026-12-03', 'Sample HMO') $$,
  '23514', null, 'an HMO payment needs the LOA number');
select throws_ok(
  $$ insert into public.payments (clinic_id, patient_id, method, amount_centavos, paid_on, hmo_loa_no)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'cash', 50000, date '2026-12-03', 'LOA-1') $$,
  '23514', null, 'HMO details belong only on HMO payments');
select lives_ok(
  $$ insert into public.payments (clinic_id, patient_id, method, amount_centavos, paid_on, hmo_id, hmo_name, hmo_card_no, hmo_loa_no)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'hmo', 50000, date '2026-12-03', (select id from ids where key = 'hmo_1'), 'Sample HMO', 'CARD-TEST', 'LOA-TEST-1') $$,
  'an HMO payment with HMO and LOA number is accepted');
select throws_ok(
  $$ update public.payments set amount_centavos = 1 where clinic_id = (select id from ids where key = 'clinic_a') and method = 'gcash' $$,
  '42501', null, 'a payment cannot be edited');
select lives_ok(
  $$ update public.payments set deleted_at = now(), void_reason = 'Wrong amount' where clinic_id = (select id from ids where key = 'clinic_a') and method = 'gcash' $$,
  'a payment can be voided with a reason');

-- ---------------------------------------------------------------------------
-- Reminder rules and the message log
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.reminder_rules (clinic_id, kind, enabled, template_text) values ((select id from ids where key = 'clinic_a'), 'appointment', true, 'Sample text') $$,
  '42501', null, 'a secretary cannot change reminder settings');
select tests.login('owner.a@example.test');
select lives_ok(
  $$ insert into public.reminder_rules (clinic_id, kind, enabled, days_offset, template_text) values ((select id from ids where key = 'clinic_a'), 'appointment', true, 1, 'Sample text') $$,
  'the owner can switch a reminder on');
select throws_ok(
  $$ insert into public.message_log (clinic_id, guardian_id, patient_id, kind, to_number, body, provider, dedupe_key)
     select (select id from ids where key = 'clinic_a'), pg.guardian_id, pg.patient_id, 'appointment', '+639170000001', 'Fake', 'test', 'k1'
     from public.patient_guardians pg where pg.patient_id = (select id from ids where key = 'child_1') $$,
  '42501', null, 'staff cannot write the message log');
select throws_ok(
  $$ select * from public.reminder_appointment_candidates(current_date) $$,
  '42501', null, 'staff cannot call the reminder job''s query');

-- Consent is enforced in the database. child_1 and child_3 both have a visit
-- tomorrow; only child_1's guardian has a mobile number, and has not consented yet.
select tests.login('secretary.a@example.test');
select public.book_appointments((select id from ids where key = 'clinic_a'), (select id from ids where key = 'doctor_a'),
  array[(select id from ids where key = 'child_1'), (select id from ids where key = 'child_3')], now() + interval '1 day', 20, 'well_child');
select tests.logout();
select is((select count(*) from public.reminder_appointment_candidates((now() at time zone 'Asia/Manila')::date)
           where clinic_id = (select id from ids where key = 'clinic_a')), 0::bigint,
  'no guardian is offered to the job without recorded consent');
select tests.login('secretary.a@example.test');
update public.guardians set reminder_consent = true where clinic_id = (select id from ids where key = 'clinic_a') and mobile = '+639170000001';
select tests.logout();
select is((select array_agg(patient_first_name) from public.reminder_appointment_candidates((now() at time zone 'Asia/Manila')::date)
           where clinic_id = (select id from ids where key = 'clinic_a')), array['Firstchild'],
  'with consent and a mobile number, tomorrow''s appointment is offered to the job');
select is((select count(*) from public.reminder_appointment_candidates((now() at time zone 'Asia/Manila')::date + 1)
           where clinic_id = (select id from ids where key = 'clinic_a')), 0::bigint,
  'an appointment on another day is not offered');
select is((select count(*) from public.reminder_vaccine_candidates() where clinic_id = (select id from ids where key = 'clinic_a')), 0::bigint,
  'vaccine reminders stay off until the owner turns them on');
update public.reminder_rules set enabled = false where clinic_id = (select id from ids where key = 'clinic_a');
select is((select count(*) from public.reminder_appointment_candidates((now() at time zone 'Asia/Manila')::date)
           where clinic_id = (select id from ids where key = 'clinic_a')), 0::bigint,
  'a reminder that is switched off offers nothing');

-- The job (service role) writes the log; one message per event and guardian.
insert into public.message_log (clinic_id, guardian_id, patient_id, kind, to_number, body, provider, dedupe_key)
  select (select id from ids where key = 'clinic_a'), pg.guardian_id, pg.patient_id, 'appointment', '+639170000001', 'Fake message', 'test', 'appointment:k1'
  from public.patient_guardians pg where pg.patient_id = (select id from ids where key = 'child_1');
select throws_ok(
  $$ insert into public.message_log (clinic_id, guardian_id, patient_id, kind, to_number, body, provider, dedupe_key)
     select (select id from ids where key = 'clinic_a'), pg.guardian_id, pg.patient_id, 'appointment', '+639170000001', 'Fake message', 'test', 'appointment:k1'
     from public.patient_guardians pg where pg.patient_id = (select id from ids where key = 'child_1') $$,
  '23505', null, 'the same reminder cannot be logged twice');
select tests.login('secretary.a@example.test');
select is((select count(*) from public.message_log), 1::bigint, 'staff can read their clinic''s message log');

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation
-- ---------------------------------------------------------------------------
select tests.login('owner.b@example.test');
select is(
  (select count(*) from public.price_items) + (select count(*) from public.hmos)
  + (select count(*) from public.charges) + (select count(*) from public.payments)
  + (select count(*) from public.reminder_rules) + (select count(*) from public.message_log),
  0::bigint, 'Clinic B cannot read Clinic A''s prices, HMOs, charges, payments, reminder rules or messages');
select throws_ok(
  $$ insert into public.payments (clinic_id, patient_id, method, amount_centavos, paid_on)
     values ((select id from ids where key = 'clinic_a'), (select id from ids where key = 'child_1'), 'cash', 100, date '2026-12-03') $$,
  '42501', null, 'Clinic B cannot record a payment in Clinic A');
select throws_ok(
  $$ insert into public.price_items (clinic_id, name, price_centavos) values ((select id from ids where key = 'clinic_a'), 'From B', 100) $$,
  '42501', null, 'Clinic B''s owner cannot add prices in Clinic A');

select * from finish();
rollback;
