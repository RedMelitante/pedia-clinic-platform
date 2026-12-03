-- M7: prescriptions, favourites, certificates and attachments.
-- Only doctors write prescriptions and certificates (docs/DECISIONS.md D1).
-- Doctors and secretaries may upload attachments (lab results, referrals).

create type public.prescription_status as enum ('draft', 'final', 'void');
create type public.document_type as enum ('med_cert', 'fit_to_school', 'clearance', 'attachment');

-- ---------------------------------------------------------------------------
-- Prescriptions
-- ---------------------------------------------------------------------------
create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  visit_id uuid,
  doctor_id uuid not null references auth.users (id) default auth.uid(),
  -- The weight the doctor prescribed against, copied from vitals when the draft starts.
  weight_used_g integer check (weight_used_g between 200 and 200000),
  status public.prescription_status not null default 'draft',
  finalized_at timestamptz,
  printed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id)
);
create index prescriptions_patient_idx on public.prescriptions (clinic_id, patient_id, created_at desc);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  prescription_id uuid not null,
  position integer not null default 1 check (position > 0),
  generic_name text not null check (char_length(btrim(generic_name)) between 1 and 160),
  brand_name text check (char_length(brand_name) <= 160),
  strength text check (char_length(strength) <= 80),
  form text check (char_length(form) <= 80),
  dose text check (char_length(dose) <= 120),
  frequency text check (char_length(frequency) <= 120),
  duration text check (char_length(duration) <= 120),
  quantity text check (char_length(quantity) <= 80),
  instructions text check (char_length(instructions) <= 500),
  -- Inputs and result of the dose helper as shown to the doctor, when used.
  dose_calc jsonb,
  -- Needs the official DOH special prescription form; never printed by the app.
  is_dangerous_drug boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  foreign key (prescription_id, clinic_id) references public.prescriptions (id, clinic_id)
);
create index prescription_items_rx_idx on public.prescription_items (prescription_id, position);

-- A doctor's own saved items, per clinic.
create table public.prescription_favourites (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  doctor_id uuid not null references auth.users (id) default auth.uid(),
  generic_name text not null check (char_length(btrim(generic_name)) between 1 and 160),
  brand_name text check (char_length(brand_name) <= 160),
  strength text check (char_length(strength) <= 80),
  form text check (char_length(form) <= 80),
  dose text check (char_length(dose) <= 120),
  frequency text check (char_length(frequency) <= 120),
  duration text check (char_length(duration) <= 120),
  quantity text check (char_length(quantity) <= 80),
  instructions text check (char_length(instructions) <= 500),
  is_dangerous_drug boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index prescription_favourites_doctor_idx on public.prescription_favourites (clinic_id, doctor_id);

-- ---------------------------------------------------------------------------
-- Certificates and attachments
-- ---------------------------------------------------------------------------
create table public.document_templates (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  type public.document_type not null check (type <> 'attachment'),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid(),
  unique (clinic_id, type)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  visit_id uuid,
  type public.document_type not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  -- Certificates: the final wording as issued. Attachments: null.
  body text check (char_length(body) <= 10000),
  -- Attachments: path in the private `attachments` bucket.
  file_path text check (char_length(file_path) <= 400),
  file_mime text check (char_length(file_mime) <= 100),
  file_size integer check (file_size >= 0),
  issued_by uuid not null references auth.users (id) default auth.uid(),
  issued_at timestamptz not null default now(),
  printed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id),
  check ((type = 'attachment') = (file_path is not null)),
  check ((type = 'attachment') = (body is null))
);
create index documents_patient_idx on public.documents (clinic_id, patient_id, issued_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['prescriptions', 'prescription_items', 'prescription_favourites', 'document_templates', 'documents'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger clinic_id_is_immutable before update on public.%I for each row execute function private.clinic_id_is_immutable()', t);
  end loop;
end $$;

-- The prescriber is always the signed-in doctor. A final prescription is
-- frozen: afterwards only "printed" and "void" can be recorded.
create or replace function private.guard_prescription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.doctor_id = auth.uid();
    new.created_by = auth.uid();
    new.status = 'draft';
    new.finalized_at = null;
    new.printed_at = null;
    return new;
  end if;

  if new.patient_id <> old.patient_id or new.doctor_id <> old.doctor_id then
    raise exception 'a prescription cannot change patient or doctor' using errcode = '42501';
  end if;
  if old.doctor_id <> auth.uid() then
    raise exception 'only the prescribing doctor can change a prescription' using errcode = '42501';
  end if;

  if old.status = 'draft' then
    if new.status = 'final' then
      -- PRD 3.7: no prescription without the doctor's PRC number.
      if not exists (
        select 1 from public.doctor_profiles p
        where p.user_id = old.doctor_id and nullif(btrim(p.prc_no), '') is not null
      ) then
        raise exception 'the doctor has no PRC number on file' using errcode = '23514';
      end if;
      if not exists (
        select 1 from public.prescription_items i
        where i.prescription_id = old.id and i.deleted_at is null
      ) then
        raise exception 'a prescription needs at least one item' using errcode = '23514';
      end if;
      new.finalized_at = now();
    else
      new.finalized_at = null;
    end if;
    new.printed_at = null;
    return new;
  end if;

  if old.status = 'void' then
    raise exception 'a void prescription cannot be changed' using errcode = '42501';
  end if;

  -- old.status = 'final'
  if new.status = 'draft'
     or new.weight_used_g is distinct from old.weight_used_g
     or new.visit_id is distinct from old.visit_id
     or new.deleted_at is distinct from old.deleted_at then
    raise exception 'a final prescription cannot be edited; void it and write a new one' using errcode = '42501';
  end if;
  new.finalized_at = old.finalized_at;
  if old.printed_at is not null then
    new.printed_at = old.printed_at;
  end if;
  return new;
end;
$$;

create trigger guard_prescription before insert or update on public.prescriptions
  for each row execute function private.guard_prescription();

-- Items can change only while their prescription is a draft owned by the caller.
create or replace function private.guard_prescription_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.prescription_id <> old.prescription_id then
    raise exception 'an item cannot move to another prescription' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.prescriptions p
    where p.id = new.prescription_id and p.clinic_id = new.clinic_id
      and p.status = 'draft' and p.doctor_id = auth.uid()
  ) then
    raise exception 'items can only change on your own draft prescription' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_prescription_item before insert or update on public.prescription_items
  for each row execute function private.guard_prescription_item();

-- Issued documents keep their wording and file; only "printed" and removal are recorded.
create or replace function private.guard_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.issued_by = auth.uid();
    new.issued_at = now();
    new.printed_at = null;
    if new.type <> 'attachment' then
      -- A certificate carries the doctor's licence, like a prescription.
      if not exists (
        select 1 from public.doctor_profiles p
        where p.user_id = auth.uid() and nullif(btrim(p.prc_no), '') is not null
      ) then
        raise exception 'the doctor has no PRC number on file' using errcode = '23514';
      end if;
    elsif (string_to_array(new.file_path, '/'))[1] is distinct from new.clinic_id::text
       or (string_to_array(new.file_path, '/'))[2] is distinct from new.patient_id::text then
      raise exception 'the file is not in this patient''s folder' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.patient_id <> old.patient_id or new.type <> old.type
     or new.title <> old.title
     or new.body is distinct from old.body
     or new.file_path is distinct from old.file_path
     or new.issued_by <> old.issued_by or new.issued_at <> old.issued_at then
    raise exception 'an issued document cannot be edited' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_document before insert or update on public.documents
  for each row execute function private.guard_document();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;
alter table public.prescription_favourites enable row level security;
alter table public.document_templates enable row level security;
alter table public.documents enable row level security;

create policy prescriptions_select on public.prescriptions for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy prescriptions_insert on public.prescriptions for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy prescriptions_update on public.prescriptions for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

create policy prescription_items_select on public.prescription_items for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy prescription_items_insert on public.prescription_items for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy prescription_items_update on public.prescription_items for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

-- Favourites are private to the doctor who saved them.
create policy prescription_favourites_select on public.prescription_favourites for select to authenticated
  using (doctor_id = (select auth.uid()) and public.is_clinic_member(clinic_id));
create policy prescription_favourites_insert on public.prescription_favourites for insert to authenticated
  with check (doctor_id = (select auth.uid())
    and public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy prescription_favourites_update on public.prescription_favourites for update to authenticated
  using (doctor_id = (select auth.uid()) and public.is_clinic_member(clinic_id))
  with check (doctor_id = (select auth.uid())
    and public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

create policy document_templates_select on public.document_templates for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy document_templates_insert on public.document_templates for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));
create policy document_templates_update on public.document_templates for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

create policy documents_select on public.documents for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy documents_insert on public.documents for insert to authenticated
  with check (
    public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[])
    or (type = 'attachment' and public.has_clinic_role(clinic_id, array['secretary']::public.clinic_role[]))
  );
create policy documents_update on public.documents for update to authenticated
  using (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['doctor']::public.clinic_role[]));

revoke all on public.prescriptions, public.prescription_items, public.prescription_favourites,
  public.document_templates, public.documents from anon, authenticated;
grant select, insert, update on public.prescriptions, public.prescription_items,
  public.prescription_favourites, public.document_templates, public.documents to authenticated;

-- ---------------------------------------------------------------------------
-- Private bucket for attachments: `<clinic_id>/<patient_id>/<file>`.
-- Read by clinic members through short-lived signed URLs; never public.
-- No update or delete policy: uploaded files are kept.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

-- Harmless helper: the clinic id at the start of an attachment path, or null.
create or replace function public.attachment_clinic(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return (string_to_array(p_name, '/'))[1]::uuid;
exception when others then
  return null;
end;
$$;
revoke all on function public.attachment_clinic(text) from public, anon;
grant execute on function public.attachment_clinic(text) to authenticated;

create policy attachments_select on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_clinic_member(public.attachment_clinic(name)));
create policy attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments'
    and public.has_clinic_role(public.attachment_clinic(name), array['doctor', 'secretary']::public.clinic_role[]));
