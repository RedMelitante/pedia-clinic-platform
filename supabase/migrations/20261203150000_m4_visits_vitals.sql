-- M4: visits, vitals, diagnoses, addenda and per-clinic visit note templates.
-- Clinical writes follow docs/DECISIONS.md D1: doctors write notes and
-- diagnoses; doctors and secretaries record vitals; every member can read.

create type public.visit_status as enum ('open', 'locked');

-- ---------------------------------------------------------------------------
-- Templates: a clinic's own headings for visit notes. The built-in defaults
-- live in the app (lib/visit-templates.ts); a row here replaces a default.
-- ---------------------------------------------------------------------------
create table public.visit_templates (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  visit_type public.visit_type not null,
  -- [{ "key": "history", "label": "History" }, ...]
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid(),
  unique (id, clinic_id),
  unique (clinic_id, visit_type)
);

-- ---------------------------------------------------------------------------
-- Visits
-- ---------------------------------------------------------------------------
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  doctor_id uuid not null references auth.users (id),
  appointment_id uuid,
  queue_entry_id uuid,
  visit_type public.visit_type not null,
  status public.visit_status not null default 'open',
  started_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by uuid references auth.users (id),
  -- { "sections": [{ "key", "label", "text" }] }: headings are copied in when
  -- the visit starts, so later template edits never change an old note.
  note jsonb not null default '{"sections": []}'::jsonb check (jsonb_typeof(note) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (appointment_id, clinic_id) references public.appointments (id, clinic_id),
  foreign key (queue_entry_id, clinic_id) references public.queue_entries (id, clinic_id)
);
create index visits_patient_idx on public.visits (clinic_id, patient_id, started_at desc);
-- A child has at most one open visit at a time in a clinic.
create unique index visits_one_open_per_patient on public.visits (clinic_id, patient_id)
  where status = 'open' and deleted_at is null;

create table public.visit_addenda (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  visit_id uuid not null,
  author_id uuid not null references auth.users (id) default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id)
);
create index visit_addenda_visit_idx on public.visit_addenda (visit_id, created_at);

create table public.vitals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  -- Null while the child is still waiting: vitals taken at the front desk are
  -- attached when the doctor starts the visit.
  visit_id uuid,
  measured_at timestamptz not null default now(),
  -- The limits below only reject typing mistakes. They are not clinical ranges.
  weight_g integer check (weight_g between 200 and 200000),
  length_cm numeric(5, 1) check (length_cm between 20 and 220),
  height_cm numeric(5, 1) check (height_cm between 20 and 220),
  head_circ_cm numeric(4, 1) check (head_circ_cm between 15 and 70),
  temp_c numeric(3, 1) check (temp_c between 30 and 45),
  heart_rate integer check (heart_rate between 20 and 300),
  resp_rate integer check (resp_rate between 5 and 150),
  o2_sat integer check (o2_sat between 50 and 100),
  recorded_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id),
  check (num_nonnulls(weight_g, length_cm, height_cm, head_circ_cm, temp_c, heart_rate, resp_rate, o2_sat) > 0)
);
create index vitals_patient_idx on public.vitals (clinic_id, patient_id, measured_at desc);
create index vitals_visit_idx on public.vitals (visit_id);

create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  visit_id uuid not null,
  -- Filled only from the signed-off ICD-10 list in reference-data/icd10/.
  icd10_code text check (char_length(icd10_code) <= 10),
  description text not null check (char_length(btrim(description)) between 1 and 300),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id)
);
create index diagnoses_visit_idx on public.diagnoses (visit_id);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.visit_templates
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.visits
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.vitals
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.diagnoses
  for each row execute function private.set_updated_at();

create trigger clinic_id_is_immutable before update on public.visit_templates
  for each row execute function private.clinic_id_is_immutable();
create trigger clinic_id_is_immutable before update on public.visits
  for each row execute function private.clinic_id_is_immutable();
create trigger clinic_id_is_immutable before update on public.vitals
  for each row execute function private.clinic_id_is_immutable();
create trigger clinic_id_is_immutable before update on public.diagnoses
  for each row execute function private.clinic_id_is_immutable();

create trigger doctor_belongs_to_clinic before insert or update of doctor_id on public.visits
  for each row execute function private.doctor_belongs_to_clinic();

-- A locked visit never changes again (PRD 3.4). Locking stamps who and when.
create or replace function private.guard_visit_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'locked' then
    raise exception 'a locked visit cannot be changed; add an addendum' using errcode = '42501';
  end if;
  if new.patient_id <> old.patient_id then
    raise exception 'a visit cannot move to another patient' using errcode = '42501';
  end if;
  if new.status = 'locked' then
    new.locked_at = now();
    new.locked_by = auth.uid();
  else
    new.locked_at = null;
    new.locked_by = null;
  end if;
  return new;
end;
$$;

create trigger guard_visit_lock before update on public.visits
  for each row execute function private.guard_visit_lock();

-- Vitals and diagnoses that belong to a locked visit are frozen with it.
create or replace function private.visit_must_be_open()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit uuid;
begin
  if tg_op = 'UPDATE' then
    v_visit := old.visit_id;
    if v_visit is not null and exists (
      select 1 from public.visits v where v.id = v_visit and v.status = 'locked'
    ) then
      raise exception 'the visit is locked' using errcode = '42501';
    end if;
  end if;
  v_visit := new.visit_id;
  if v_visit is not null and exists (
    select 1 from public.visits v where v.id = v_visit and v.status = 'locked'
  ) then
    raise exception 'the visit is locked' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger visit_must_be_open before insert or update on public.vitals
  for each row execute function private.visit_must_be_open();
create trigger visit_must_be_open before insert or update on public.diagnoses
  for each row execute function private.visit_must_be_open();

-- Vitals stay with the visit's own patient.
create or replace function private.vitals_match_visit_patient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visit_id is not null and not exists (
    select 1 from public.visits v where v.id = new.visit_id and v.patient_id = new.patient_id
  ) then
    raise exception 'vitals and visit belong to different patients' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger vitals_match_visit_patient before insert or update of visit_id, patient_id on public.vitals
  for each row execute function private.vitals_match_visit_patient();

-- Addenda are only for locked visits, and are signed by the server.
create or replace function private.stamp_addendum()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.visits v
    where v.id = new.visit_id and v.clinic_id = new.clinic_id and v.status = 'locked'
  ) then
    raise exception 'addenda can only be added to a locked visit' using errcode = '23514';
  end if;
  new.author_id = auth.uid();
  new.created_at = now();
  return new;
end;
$$;

create trigger stamp_addendum before insert on public.visit_addenda
  for each row execute function private.stamp_addendum();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.visit_templates enable row level security;
alter table public.visits enable row level security;
alter table public.visit_addenda enable row level security;
alter table public.vitals enable row level security;
alter table public.diagnoses enable row level security;

create policy visit_templates_select on public.visit_templates for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy visit_templates_insert on public.visit_templates for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy visit_templates_update on public.visit_templates for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

create policy visits_select on public.visits for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy visits_insert on public.visits for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy visits_update on public.visits for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

create policy visit_addenda_select on public.visit_addenda for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy visit_addenda_insert on public.visit_addenda for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

create policy vitals_select on public.vitals for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy vitals_insert on public.vitals for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));
create policy vitals_update on public.vitals for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor', 'secretary']::public.clinic_role[]));

create policy diagnoses_select on public.diagnoses for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy diagnoses_insert on public.diagnoses for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy diagnoses_update on public.diagnoses for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

revoke all on public.visit_templates, public.visits, public.visit_addenda, public.vitals, public.diagnoses
  from anon, authenticated;
grant select, insert, update on public.visit_templates, public.visits, public.vitals, public.diagnoses
  to authenticated;
-- Addenda are append-only: no update, no delete.
grant select, insert on public.visit_addenda to authenticated;

-- ---------------------------------------------------------------------------
-- Start (or reopen) a child's visit as the signed-in doctor.
-- ---------------------------------------------------------------------------
create or replace function public.start_visit(
  p_clinic_id uuid,
  p_patient_id uuid,
  p_visit_type public.visit_type,
  p_note jsonb,
  p_queue_entry_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_visit uuid;
  v_appointment uuid;
  v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  select v.id into v_visit
  from public.visits v
  where v.clinic_id = p_clinic_id and v.patient_id = p_patient_id
    and v.status = 'open' and v.deleted_at is null;
  if v_visit is not null then
    return v_visit;
  end if;

  if p_queue_entry_id is not null then
    select q.appointment_id into v_appointment
    from public.queue_entries q
    where q.id = p_queue_entry_id and q.clinic_id = p_clinic_id and q.patient_id = p_patient_id;
  end if;

  insert into public.visits (
    clinic_id, patient_id, doctor_id, appointment_id, queue_entry_id, visit_type, note
  )
  values (
    p_clinic_id, p_patient_id, auth.uid(), v_appointment, p_queue_entry_id, p_visit_type,
    coalesce(p_note, '{"sections": []}'::jsonb)
  )
  returning id into v_visit;

  -- Attach vitals taken today before the visit was opened.
  update public.vitals set visit_id = v_visit
  where clinic_id = p_clinic_id and patient_id = p_patient_id and visit_id is null
    and deleted_at is null
    and (measured_at at time zone 'Asia/Manila')::date = v_today;

  insert into public.audit_log (clinic_id, action, entity, entity_id)
  values (p_clinic_id, 'create', 'visits', v_visit);

  return v_visit;
end;
$$;

revoke all on function public.start_visit(uuid, uuid, public.visit_type, jsonb, uuid) from public, anon;
grant execute on function public.start_visit(uuid, uuid, public.visit_type, jsonb, uuid) to authenticated;
