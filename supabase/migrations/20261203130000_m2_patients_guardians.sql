-- M2: patients, guardians and the links between them.
-- Write access: doctors and secretaries (docs/DECISIONS.md D1). Never hard-deleted.

create extension if not exists pg_trgm with schema extensions;

create type public.sex as enum ('male', 'female');

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 80),
  middle_name text check (char_length(middle_name) <= 80),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 80),
  sex public.sex not null,
  dob date not null check (dob >= date '1900-01-01'),
  -- The ranges below only catch typing mistakes; they are not clinical limits.
  birth_weight_g integer check (birth_weight_g between 200 and 9000),
  birth_length_cm numeric(4, 1) check (birth_length_cm between 20 and 70),
  gestational_age_weeks integer check (gestational_age_weeks between 20 and 45),
  gestational_age_days integer check (gestational_age_days between 0 and 6),
  blood_type text check (blood_type in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  -- Array of free-text allergy names as written by the clinic.
  allergies jsonb not null default '[]'::jsonb check (jsonb_typeof(allergies) = 'array'),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id)
);
create index patients_clinic_idx on public.patients (clinic_id) where deleted_at is null;
create index patients_name_trgm_idx on public.patients
  using gin ((lower(first_name || ' ' || coalesce(middle_name, '') || ' ' || last_name)) extensions.gin_trgm_ops);

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 160),
  relationship_default text check (char_length(relationship_default) <= 40),
  -- Philippine mobile number in +639XXXXXXXXX form.
  mobile text check (mobile ~ '^\+639\d{9}$'),
  email text check (email = lower(email) and email like '%_@_%'),
  reminder_consent boolean not null default false,
  consent_recorded_at timestamptz,
  consent_recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id)
);
-- One guardian record per mobile number per clinic, so siblings share it.
create unique index guardians_clinic_mobile_key on public.guardians (clinic_id, mobile)
  where deleted_at is null and mobile is not null;
create index guardians_name_trgm_idx on public.guardians
  using gin ((lower(full_name)) extensions.gin_trgm_ops);

create table public.patient_guardians (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  guardian_id uuid not null,
  relationship text not null check (char_length(btrim(relationship)) between 1 and 40),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (patient_id, guardian_id),
  -- Both sides must belong to the same clinic as the link.
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (guardian_id, clinic_id) references public.guardians (id, clinic_id)
);
create index patient_guardians_guardian_idx on public.patient_guardians (guardian_id);
create unique index patient_guardians_one_primary on public.patient_guardians (patient_id)
  where is_primary and deleted_at is null;

create trigger set_updated_at before update on public.patients
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.guardians
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.patient_guardians
  for each row execute function private.set_updated_at();

-- Rows never move between clinics.
create or replace function private.clinic_id_is_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.clinic_id <> old.clinic_id then
    raise exception 'clinic_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger clinic_id_is_immutable before update on public.patients
  for each row execute function private.clinic_id_is_immutable();
create trigger clinic_id_is_immutable before update on public.guardians
  for each row execute function private.clinic_id_is_immutable();
create trigger clinic_id_is_immutable before update on public.patient_guardians
  for each row execute function private.clinic_id_is_immutable();

-- Reminder consent is stamped by the server with who recorded it and when,
-- whenever it is first set or changed (PRD 3.10).
create or replace function private.stamp_reminder_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.reminder_consent is distinct from old.reminder_consent then
    new.consent_recorded_at = now();
    new.consent_recorded_by = auth.uid();
  else
    new.consent_recorded_at = old.consent_recorded_at;
    new.consent_recorded_by = old.consent_recorded_by;
  end if;
  return new;
end;
$$;

create trigger stamp_reminder_consent before insert or update on public.guardians
  for each row execute function private.stamp_reminder_consent();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.patients enable row level security;
alter table public.guardians enable row level security;
alter table public.patient_guardians enable row level security;

create policy patients_select on public.patients for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy patients_insert on public.patients for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));
create policy patients_update on public.patients for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));

create policy guardians_select on public.guardians for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy guardians_insert on public.guardians for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));
create policy guardians_update on public.guardians for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));

create policy patient_guardians_select on public.patient_guardians for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy patient_guardians_insert on public.patient_guardians for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));
create policy patient_guardians_update on public.patient_guardians for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));

revoke all on public.patients, public.guardians, public.patient_guardians from anon, authenticated;
grant select, insert, update on public.patients, public.guardians, public.patient_guardians
  to authenticated;

-- ---------------------------------------------------------------------------
-- Functions (SECURITY INVOKER: RLS applies to the caller)
-- ---------------------------------------------------------------------------

-- Links a guardian to a patient, reusing the clinic's existing guardian with the
-- same mobile number so siblings share one guardian record. Returns the guardian id.
create or replace function public.link_guardian(
  p_clinic_id uuid,
  p_patient_id uuid,
  p_full_name text,
  p_relationship text,
  p_mobile text default null,
  p_email text default null,
  p_reminder_consent boolean default false,
  p_is_primary boolean default false
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_guardian uuid;
begin
  if p_mobile is not null then
    select g.id into v_guardian
    from public.guardians g
    where g.clinic_id = p_clinic_id and g.mobile = p_mobile and g.deleted_at is null;
  end if;

  if v_guardian is null then
    insert into public.guardians (clinic_id, full_name, relationship_default, mobile, email, reminder_consent)
    values (p_clinic_id, btrim(p_full_name), btrim(p_relationship), p_mobile,
            nullif(lower(btrim(p_email)), ''), coalesce(p_reminder_consent, false))
    returning id into v_guardian;

    insert into public.audit_log (clinic_id, action, entity, entity_id)
    values (p_clinic_id, 'create', 'guardians', v_guardian);
  end if;

  if p_is_primary then
    update public.patient_guardians set is_primary = false
    where patient_id = p_patient_id and is_primary and deleted_at is null;
  end if;

  insert into public.patient_guardians (clinic_id, patient_id, guardian_id, relationship, is_primary)
  values (p_clinic_id, p_patient_id, v_guardian, btrim(p_relationship), coalesce(p_is_primary, false))
  on conflict (patient_id, guardian_id) do update
    set relationship = excluded.relationship, is_primary = excluded.is_primary, deleted_at = null;

  return v_guardian;
end;
$$;

-- Registers a child with their first (primary) guardian in one transaction.
create or replace function public.register_patient(
  p_clinic_id uuid,
  p_first_name text,
  p_last_name text,
  p_sex public.sex,
  p_dob date,
  p_guardian_name text,
  p_guardian_relationship text,
  p_middle_name text default null,
  p_birth_weight_g integer default null,
  p_birth_length_cm numeric default null,
  p_gestational_age_weeks integer default null,
  p_gestational_age_days integer default null,
  p_blood_type text default null,
  p_allergies jsonb default '[]'::jsonb,
  p_notes text default null,
  p_guardian_mobile text default null,
  p_guardian_email text default null,
  p_reminder_consent boolean default false
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_patient uuid;
begin
  if p_dob > (now() at time zone 'Asia/Manila')::date then
    raise exception 'date of birth cannot be in the future' using errcode = '22008';
  end if;

  insert into public.patients (
    clinic_id, first_name, middle_name, last_name, sex, dob, birth_weight_g, birth_length_cm,
    gestational_age_weeks, gestational_age_days, blood_type, allergies, notes
  )
  values (
    p_clinic_id, btrim(p_first_name), nullif(btrim(p_middle_name), ''), btrim(p_last_name), p_sex,
    p_dob, p_birth_weight_g, p_birth_length_cm, p_gestational_age_weeks, p_gestational_age_days,
    p_blood_type, coalesce(p_allergies, '[]'::jsonb), nullif(btrim(p_notes), '')
  )
  returning id into v_patient;

  insert into public.audit_log (clinic_id, action, entity, entity_id)
  values (p_clinic_id, 'create', 'patients', v_patient);

  perform public.link_guardian(
    p_clinic_id, v_patient, p_guardian_name, p_guardian_relationship, p_guardian_mobile,
    p_guardian_email, p_reminder_consent, true
  );

  return v_patient;
end;
$$;

-- Search by child name, guardian name or mobile number (PRD 3.2).
create or replace function public.search_patients(p_clinic_id uuid, p_query text, p_limit integer default 30)
returns table (
  id uuid,
  first_name text,
  middle_name text,
  last_name text,
  sex public.sex,
  dob date,
  guardian_name text,
  guardian_mobile text
)
language sql
stable
set search_path = ''
as $$
  with q as (
    select lower(btrim(coalesce(p_query, ''))) as text,
           regexp_replace(coalesce(p_query, ''), '\D', '', 'g') as digits
  )
  select p.id, p.first_name, p.middle_name, p.last_name, p.sex, p.dob,
         pg.full_name, pg.mobile
  from public.patients p
  cross join q
  left join lateral (
    select g.full_name, g.mobile
    from public.patient_guardians l
    join public.guardians g on g.id = l.guardian_id and g.deleted_at is null
    where l.patient_id = p.id and l.deleted_at is null
    order by l.is_primary desc, l.created_at
    limit 1
  ) pg on true
  where p.clinic_id = p_clinic_id
    and p.deleted_at is null
    and (
      q.text = ''
      or lower(p.first_name || ' ' || coalesce(p.middle_name, '') || ' ' || p.last_name) like '%' || q.text || '%'
      or lower(p.last_name || ' ' || p.first_name) like '%' || q.text || '%'
      or exists (
        select 1
        from public.patient_guardians l
        join public.guardians g on g.id = l.guardian_id and g.deleted_at is null
        where l.patient_id = p.id and l.deleted_at is null
          and (
            lower(g.full_name) like '%' || q.text || '%'
            -- match on the last 10 digits so 0917…, 63917… and +63917… all work
            or (char_length(q.digits) >= 4 and right(g.mobile, 10) like '%' || right(q.digits, 10) || '%')
          )
      )
    )
  order by p.last_name, p.first_name
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

revoke all on function public.link_guardian(uuid, uuid, text, text, text, text, boolean, boolean) from public, anon;
revoke all on function public.register_patient(uuid, text, text, public.sex, date, text, text, text, integer, numeric, integer, integer, text, jsonb, text, text, text, boolean) from public, anon;
revoke all on function public.search_patients(uuid, text, integer) from public, anon;
grant execute on function public.link_guardian(uuid, uuid, text, text, text, text, boolean, boolean) to authenticated;
grant execute on function public.register_patient(uuid, text, text, public.sex, date, text, text, text, integer, numeric, integer, integer, text, jsonb, text, text, text, boolean) to authenticated;
grant execute on function public.search_patients(uuid, text, integer) to authenticated;
