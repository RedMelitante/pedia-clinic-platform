-- M6: immunization records. Roles follow docs/DECISIONS.md D1:
--   * a dose given in the clinic is recorded by a doctor;
--   * past doses from the baby book may be encoded by a secretary and stay
--     unverified until a doctor confirms them.

create type public.dose_source as enum ('clinic_stock', 'brought_by_parent', 'given_elsewhere');

create table public.immunizations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  visit_id uuid,
  -- Set only from a signed-off schedule in reference-data/immunization/.
  vaccine_code text check (char_length(vaccine_code) <= 40),
  -- What the record or baby book says, as written by staff.
  vaccine_name text not null check (char_length(btrim(vaccine_name)) between 1 and 120),
  dose_label text check (char_length(dose_label) <= 40),
  product_name text check (char_length(product_name) <= 120),
  lot_no text check (char_length(lot_no) <= 60),
  expiry_date date,
  site text check (char_length(site) <= 60),
  route text check (char_length(route) <= 60),
  given_on date not null,
  given_by uuid references auth.users (id),
  source public.dose_source not null,
  is_historical boolean not null default false,
  verified_at timestamptz,
  verified_by uuid references auth.users (id),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id),
  -- A dose cannot be dated in the future (one day of slack for time zones).
  check (given_on <= (now() at time zone 'Asia/Manila')::date + 1)
);
create index immunizations_patient_idx on public.immunizations (clinic_id, patient_id, given_on);

create trigger set_updated_at before update on public.immunizations
  for each row execute function private.set_updated_at();
create trigger clinic_id_is_immutable before update on public.immunizations
  for each row execute function private.clinic_id_is_immutable();
create trigger visit_must_be_open before insert or update on public.immunizations
  for each row execute function private.visit_must_be_open();
create trigger dose_matches_visit_patient before insert or update of visit_id, patient_id on public.immunizations
  for each row execute function private.vitals_match_visit_patient();

-- Verification is decided by the server from who is writing, never by the client.
create or replace function private.stamp_immunization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_doctor boolean := public.has_clinic_role(new.clinic_id, array['doctor']::public.clinic_role[]);
begin
  if tg_op = 'INSERT' then
    new.created_by = auth.uid();
    if v_is_doctor then
      -- A doctor's own entry is verified by that doctor.
      new.verified_at = now();
      new.verified_by = auth.uid();
      if not new.is_historical then
        new.given_by = auth.uid();
      end if;
    else
      if not new.is_historical then
        raise exception 'only a doctor can record a dose given in the clinic' using errcode = '42501';
      end if;
      new.verified_at = null;
      new.verified_by = null;
      new.given_by = null;
      new.visit_id = null;
    end if;
    return new;
  end if;

  if new.patient_id <> old.patient_id then
    raise exception 'a dose cannot move to another patient' using errcode = '42501';
  end if;
  if old.verified_at is not null then
    -- Once verified, it stays verified by the same person.
    new.verified_at = old.verified_at;
    new.verified_by = old.verified_by;
  elsif new.verified_at is not null then
    new.verified_at = now();
    new.verified_by = auth.uid();
  end if;
  return new;
end;
$$;

create trigger stamp_immunization before insert or update on public.immunizations
  for each row execute function private.stamp_immunization();

alter table public.immunizations enable row level security;

create policy immunizations_select on public.immunizations for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy immunizations_insert on public.immunizations for insert to authenticated
  with check (
    public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[])
    or (is_historical and public.has_clinic_role(clinic_id, array['secretary']::public.clinic_role[]))
  );
create policy immunizations_update on public.immunizations for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

revoke all on public.immunizations from anon, authenticated;
grant select, insert, update on public.immunizations to authenticated;
