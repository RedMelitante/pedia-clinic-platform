-- M3: appointments and the daily queue. Scheduling is front-desk work, so any
-- active clinic member may write; clinical records stay restricted (D1).

create type public.visit_type as enum ('well_child', 'sick', 'vaccine_only', 'follow_up');
create type public.appointment_status as enum ('booked', 'arrived', 'completed', 'cancelled', 'no_show');
create type public.queue_status as enum ('waiting', 'with_doctor', 'billing', 'finished', 'cancelled');

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  doctor_id uuid not null references auth.users (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  visit_type public.visit_type not null,
  status public.appointment_status not null default 'booked',
  notes text check (char_length(notes) <= 500),
  -- Siblings booked in one action share a group id.
  booking_group_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id),
  check (ends_at > starts_at),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id)
);
create index appointments_clinic_start_idx on public.appointments (clinic_id, starts_at);
create index appointments_patient_idx on public.appointments (patient_id);

create table public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  appointment_id uuid,
  doctor_id uuid references auth.users (id),
  -- The clinic's calendar day (Asia/Manila), not a UTC day.
  queue_date date not null,
  position integer not null check (position > 0),
  status public.queue_status not null default 'waiting',
  visit_type public.visit_type not null,
  arrived_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  unique (id, clinic_id),
  unique (clinic_id, queue_date, position),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (appointment_id, clinic_id) references public.appointments (id, clinic_id)
);
-- A child can be in the active queue only once per day.
create unique index queue_entries_one_active_per_day on public.queue_entries (clinic_id, queue_date, patient_id)
  where status not in ('finished', 'cancelled');
create index queue_entries_day_idx on public.queue_entries (clinic_id, queue_date, status, position);

create trigger set_updated_at before update on public.appointments
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.queue_entries
  for each row execute function private.set_updated_at();
create trigger clinic_id_is_immutable before update on public.appointments
  for each row execute function private.clinic_id_is_immutable();
create trigger clinic_id_is_immutable before update on public.queue_entries
  for each row execute function private.clinic_id_is_immutable();

-- The doctor on an appointment or queue entry must be an active doctor of that clinic.
create or replace function private.doctor_belongs_to_clinic()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.doctor_id is not null and not exists (
    select 1 from public.clinic_members m
    where m.clinic_id = new.clinic_id and m.user_id = new.doctor_id
      and m.status = 'active' and 'doctor' = any (m.roles)
  ) then
    raise exception 'doctor is not an active doctor of this clinic' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger doctor_belongs_to_clinic before insert or update of doctor_id on public.appointments
  for each row execute function private.doctor_belongs_to_clinic();
create trigger doctor_belongs_to_clinic before insert or update of doctor_id on public.queue_entries
  for each row execute function private.doctor_belongs_to_clinic();

-- Queue timestamps follow the status, set by the server.
create or replace function private.stamp_queue_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'with_doctor' and new.started_at is null then
      new.started_at = now();
    end if;
    if new.status in ('finished', 'cancelled') then
      new.finished_at = now();
    else
      new.finished_at = null;
    end if;
  end if;
  return new;
end;
$$;

create trigger stamp_queue_status before update on public.queue_entries
  for each row execute function private.stamp_queue_status();

-- Finishing a queue entry completes its appointment.
create or replace function private.complete_appointment_from_queue()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'finished' and old.status is distinct from 'finished'
     and new.appointment_id is not null then
    update public.appointments set status = 'completed'
    where id = new.appointment_id and clinic_id = new.clinic_id and status = 'arrived';
  end if;
  return null;
end;
$$;

create trigger complete_appointment_from_queue after update of status on public.queue_entries
  for each row execute function private.complete_appointment_from_queue();

alter table public.appointments enable row level security;
alter table public.queue_entries enable row level security;

create policy appointments_select on public.appointments for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy appointments_insert on public.appointments for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy appointments_update on public.appointments for update to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy queue_entries_select on public.queue_entries for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy queue_entries_insert on public.queue_entries for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy queue_entries_update on public.queue_entries for update to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

revoke all on public.appointments, public.queue_entries from anon, authenticated;
grant select, insert, update on public.appointments, public.queue_entries to authenticated;

-- Books the same slot for one or more children (siblings) in one action (PRD 3.3).
create or replace function public.book_appointments(
  p_clinic_id uuid,
  p_doctor_id uuid,
  p_patient_ids uuid[],
  p_starts_at timestamptz,
  p_duration_minutes integer,
  p_visit_type public.visit_type,
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_group uuid := gen_random_uuid();
  v_patient uuid;
  v_appointment uuid;
begin
  if p_patient_ids is null or cardinality(p_patient_ids) < 1 then
    raise exception 'at least one patient is required' using errcode = '22023';
  end if;
  if p_duration_minutes is null or p_duration_minutes not between 5 and 240 then
    raise exception 'duration must be between 5 and 240 minutes' using errcode = '22023';
  end if;

  foreach v_patient in array (select array_agg(distinct x) from unnest(p_patient_ids) x) loop
    insert into public.appointments (
      clinic_id, patient_id, doctor_id, starts_at, ends_at, visit_type, notes, booking_group_id
    )
    values (
      p_clinic_id, v_patient, p_doctor_id, p_starts_at,
      p_starts_at + make_interval(mins => p_duration_minutes), p_visit_type,
      nullif(btrim(p_notes), ''), v_group
    )
    returning id into v_appointment;

    insert into public.audit_log (clinic_id, action, entity, entity_id)
    values (p_clinic_id, 'create', 'appointments', v_appointment);
  end loop;

  return v_group;
end;
$$;

-- Adds a child to today's queue: a walk-in, or the arrival of a booked appointment.
create or replace function public.add_to_queue(
  p_clinic_id uuid,
  p_patient_id uuid,
  p_visit_type public.visit_type,
  p_doctor_id uuid default null,
  p_appointment_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_position integer;
  v_entry uuid;
begin
  -- Serialise queue numbering per clinic and day.
  perform pg_advisory_xact_lock(hashtextextended(p_clinic_id::text || v_today::text, 0));

  select coalesce(max(q.position), 0) + 1 into v_position
  from public.queue_entries q
  where q.clinic_id = p_clinic_id and q.queue_date = v_today;

  insert into public.queue_entries (
    clinic_id, patient_id, appointment_id, doctor_id, queue_date, position, visit_type
  )
  values (p_clinic_id, p_patient_id, p_appointment_id, p_doctor_id, v_today, v_position, p_visit_type)
  returning id into v_entry;

  if p_appointment_id is not null then
    update public.appointments set status = 'arrived'
    where id = p_appointment_id and clinic_id = p_clinic_id and status = 'booked';
  end if;

  insert into public.audit_log (clinic_id, action, entity, entity_id)
  values (p_clinic_id, 'create', 'queue_entries', v_entry);

  return v_entry;
end;
$$;

revoke all on function public.book_appointments(uuid, uuid, uuid[], timestamptz, integer, public.visit_type, text) from public, anon;
revoke all on function public.add_to_queue(uuid, uuid, public.visit_type, uuid, uuid) from public, anon;
grant execute on function public.book_appointments(uuid, uuid, uuid[], timestamptz, integer, public.visit_type, text) to authenticated;
grant execute on function public.add_to_queue(uuid, uuid, public.visit_type, uuid, uuid) to authenticated;
