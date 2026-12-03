-- M1: cross-clinic isolation and role restrictions (CLAUDE.md rule 1).
-- All people here are fake test users.
begin;
select plan(36);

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
  ('owner_b', tests.make_user('owner.b@example.test')),
  ('stranger', tests.make_user('stranger@example.test'));

-- ---------------------------------------------------------------------------
-- Setup through the real RPCs
-- ---------------------------------------------------------------------------
select tests.login('owner.a@example.test');
insert into ids (key, id) values ('clinic_a', public.create_clinic('Clinic A', 'Owner A', false));
insert into ids (key, token) values
  ('invite_doctor', public.create_invite((select id from ids where key = 'clinic_a'),
     'Doctor.A@example.test', array['doctor']::public.clinic_role[])),
  ('invite_secretary', public.create_invite((select id from ids where key = 'clinic_a'),
     'secretary.a@example.test', array['secretary']::public.clinic_role[]));

select tests.login('owner.b@example.test');
insert into ids (key, id) values ('clinic_b', public.create_clinic('Clinic B', 'Owner B', true));

-- ---------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------
select tests.login('stranger@example.test');
select is(
  (select count(*) from public.get_invite((select token from ids where key = 'invite_doctor'))),
  1::bigint, 'an invited person can look up a valid invite by token');
select is(
  (select email_matches from public.get_invite((select token from ids where key = 'invite_doctor'))),
  false, 'get_invite reports when the invite is for a different email');
select throws_ok(
  $$ select public.accept_invite((select token from ids where key = 'invite_doctor'), 'Stranger') $$,
  '42501', null, 'an invite cannot be accepted by a different email address');

select tests.login('doctor.a@example.test');
select is(
  public.accept_invite((select token from ids where key = 'invite_doctor'), 'Doctor A'),
  (select id from ids where key = 'clinic_a'),
  'the invited doctor accepts (email match is case-insensitive)');
select throws_ok(
  $$ select public.accept_invite((select token from ids where key = 'invite_doctor'), 'Doctor A') $$,
  '22023', null, 'an invite cannot be used twice');

select tests.login('secretary.a@example.test');
select lives_ok(
  $$ select public.accept_invite((select token from ids where key = 'invite_secretary'), 'Secretary A') $$,
  'the invited secretary accepts');

select tests.login('secretary.a@example.test');
select throws_ok(
  $$ select public.create_invite((select id from ids where key = 'clinic_a'), 'x@example.test',
       array['owner']::public.clinic_role[]) $$,
  '42501', null, 'a secretary cannot invite staff');
select tests.login('owner.b@example.test');
select throws_ok(
  $$ select public.create_invite((select id from ids where key = 'clinic_a'), 'x@example.test',
       array['owner']::public.clinic_role[]) $$,
  '42501', null, 'an owner of another clinic cannot invite staff into this clinic');
select is((select count(*) from public.clinic_invites), 0::bigint,
  'Clinic B owner sees none of Clinic A''s invites');

-- ---------------------------------------------------------------------------
-- Cross-clinic isolation: Clinic B's owner against Clinic A's rows
-- ---------------------------------------------------------------------------
select is((select count(*) from public.clinics), 1::bigint, 'Clinic B owner sees only their own clinic');
select is((select count(*) from public.clinics where id = (select id from ids where key = 'clinic_a')),
  0::bigint, 'Clinic B owner cannot read Clinic A');
select is((select count(*) from public.clinic_members
           where clinic_id = (select id from ids where key = 'clinic_a')),
  0::bigint, 'Clinic B owner cannot read Clinic A''s members');
select is((select count(*) from public.audit_log
           where clinic_id = (select id from ids where key = 'clinic_a')),
  0::bigint, 'Clinic B owner cannot read Clinic A''s audit log');

update public.clinics set name = 'Hacked' where id = (select id from ids where key = 'clinic_a');
update public.clinic_members set roles = array['secretary']::public.clinic_role[]
  where clinic_id = (select id from ids where key = 'clinic_a');
select throws_ok(
  $$ insert into public.audit_log (clinic_id, action, entity)
     values ((select id from ids where key = 'clinic_a'), 'view', 'patients') $$,
  '42501', null, 'Clinic B owner cannot write to Clinic A''s audit log');

select tests.logout();
select is((select name from public.clinics where id = (select id from ids where key = 'clinic_a')),
  'Clinic A', 'Clinic B owner''s update of Clinic A changed nothing');
select is((select count(*) from public.clinic_members
           where clinic_id = (select id from ids where key = 'clinic_a') and 'secretary' = all (roles)),
  1::bigint, 'Clinic B owner''s update of Clinic A''s members changed nothing');

-- A signed-in user with no clinic sees nothing at all.
select tests.login('stranger@example.test');
select is((select count(*) from public.clinics), 0::bigint, 'a user with no clinic sees no clinics');
select is((select count(*) from public.clinic_members), 0::bigint, 'a user with no clinic sees no members');
select is((select count(*) from public.doctor_profiles), 0::bigint, 'a user with no clinic sees no doctor profiles');

-- ---------------------------------------------------------------------------
-- Role restrictions inside Clinic A
-- ---------------------------------------------------------------------------
select tests.login('secretary.a@example.test');
select is((select count(*) from public.clinic_members), 3::bigint, 'a secretary sees the clinic''s staff');
update public.clinics set name = 'Renamed by secretary';
update public.clinic_members set roles = array['owner']::public.clinic_role[]
  where user_id = (select id from ids where key = 'secretary_a');
select is((select count(*) from public.audit_log), 0::bigint, 'a secretary cannot read the audit log');
select lives_ok(
  $$ insert into public.audit_log (clinic_id, action, entity)
     values ((select id from ids where key = 'clinic_a'), 'view', 'patients') $$,
  'a member can write an audit row for their own clinic');
select throws_ok(
  $$ insert into public.audit_log (clinic_id, actor_id, action, entity)
     values ((select id from ids where key = 'clinic_a'),
             (select id from ids where key = 'owner_a'), 'view', 'patients') $$,
  '42501', null, 'a member cannot write an audit row in someone else''s name');
select throws_ok(
  $$ insert into public.clinics (name) values ('Direct insert') $$,
  '42501', null, 'clinics cannot be inserted directly, only through create_clinic()');

select tests.logout();
select is((select name from public.clinics where id = (select id from ids where key = 'clinic_a')),
  'Clinic A', 'a secretary cannot rename the clinic');
select is((select roles from public.clinic_members where user_id = (select id from ids where key = 'secretary_a')),
  array['secretary']::public.clinic_role[], 'a secretary cannot promote themselves');

-- Owner abilities and the last-owner rule.
select tests.login('owner.a@example.test');
select ok((select count(*) from public.audit_log) >= 4, 'an owner can read the clinic''s audit log');
select throws_ok(
  $$ update public.clinic_members set status = 'removed'
     where user_id = (select id from ids where key = 'owner_a') $$,
  '23514', null, 'the last active owner cannot be removed');
select lives_ok(
  $$ update public.clinic_members set status = 'removed'
     where user_id = (select id from ids where key = 'secretary_a') $$,
  'an owner can remove a staff member');

select tests.login('secretary.a@example.test');
select is((select count(*) from public.clinics), 0::bigint, 'a removed member loses access to the clinic');

-- ---------------------------------------------------------------------------
-- Doctor profiles (D3)
-- ---------------------------------------------------------------------------
select tests.login('doctor.a@example.test');
select lives_ok(
  $$ insert into public.doctor_profiles (user_id, full_name, prc_no)
     values ((select id from ids where key = 'doctor_a'), 'Test Doctor A, MD', '0000000') $$,
  'a doctor can create their own profile');
select throws_ok(
  $$ insert into public.doctor_profiles (user_id, full_name)
     values ((select id from ids where key = 'owner_a'), 'Forged profile') $$,
  '42501', null, 'a user cannot create a profile for someone else');

select tests.login('owner.a@example.test');
select is((select count(*) from public.doctor_profiles), 1::bigint,
  'a colleague in the same clinic can read the doctor''s profile');
select tests.login('owner.b@example.test');
select is((select count(*) from public.doctor_profiles), 0::bigint,
  'a user from another clinic cannot read the doctor''s profile');

-- ---------------------------------------------------------------------------
-- Append-only audit log, even for privileged roles
-- ---------------------------------------------------------------------------
select tests.logout();
select throws_ok($$ update public.audit_log set action = 'delete' $$, '42501', null,
  'audit_log rows cannot be updated, even by a privileged role');
select throws_ok($$ delete from public.audit_log $$, '42501', null,
  'audit_log rows cannot be deleted, even by a privileged role');

select * from finish();
rollback;
