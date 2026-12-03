-- M8: price list, HMOs, charges, payments, reminder rules and the message log.
-- Billing is front-desk work: any active member records charges and payments.
-- The owner keeps the price list, the HMO list and the reminder settings.
-- Money is integer centavos, currency PHP (CLAUDE.md rule 8).
-- This is an internal record, not a BIR invoice (PRD 3.9).

create type public.price_category as enum ('consult', 'vaccine', 'procedure', 'other');
create type public.payment_method as enum ('cash', 'gcash', 'maya', 'card', 'hmo');
create type public.reminder_kind as enum ('appointment', 'vaccine_due', 'vaccine_overdue');
create type public.message_status as enum ('queued', 'sent', 'failed');

-- ---------------------------------------------------------------------------
-- Price list and HMO list
-- ---------------------------------------------------------------------------
create table public.price_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category public.price_category not null default 'consult',
  price_centavos integer not null check (price_centavos between 0 and 100000000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id)
);
create index price_items_clinic_idx on public.price_items (clinic_id, category, name);

create table public.hmos (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  unique (id, clinic_id)
);
create unique index hmos_name_idx on public.hmos (clinic_id, lower(btrim(name))) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Charges and payments
-- ---------------------------------------------------------------------------
create table public.charges (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  visit_id uuid,
  price_item_id uuid,
  -- Copied from the price list when charged, so later price edits never change old bills.
  description text not null check (char_length(btrim(description)) between 1 and 160),
  quantity integer not null default 1 check (quantity between 1 and 999),
  unit_centavos integer not null check (unit_centavos between 0 and 100000000),
  amount_centavos bigint generated always as (quantity::bigint * unit_centavos) stored,
  -- The clinic day (Asia/Manila) the charge belongs to.
  billed_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  -- A wrong entry is voided with a reason, never deleted.
  deleted_at timestamptz,
  void_reason text check (char_length(void_reason) <= 200),
  voided_by uuid references auth.users (id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id),
  foreign key (price_item_id, clinic_id) references public.price_items (id, clinic_id),
  check ((deleted_at is null) = (void_reason is null))
);
create index charges_patient_idx on public.charges (clinic_id, patient_id, billed_on desc);
create index charges_day_idx on public.charges (clinic_id, billed_on);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  patient_id uuid not null,
  visit_id uuid,
  method public.payment_method not null,
  amount_centavos integer not null check (amount_centavos between 1 and 100000000),
  -- GCash/Maya reference or card approval code, as typed by staff.
  reference text check (char_length(reference) <= 80),
  hmo_id uuid,
  -- Copied from the HMO list when paid.
  hmo_name text check (char_length(hmo_name) <= 120),
  hmo_card_no text check (char_length(hmo_card_no) <= 60),
  hmo_loa_no text check (char_length(hmo_loa_no) <= 60),
  paid_on date not null,
  received_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz,
  void_reason text check (char_length(void_reason) <= 200),
  voided_by uuid references auth.users (id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id),
  foreign key (hmo_id, clinic_id) references public.hmos (id, clinic_id),
  check ((deleted_at is null) = (void_reason is null)),
  -- An HMO payment always names the HMO and carries the approval (LOA) number.
  check (method <> 'hmo' or (btrim(coalesce(hmo_name, '')) <> '' and btrim(coalesce(hmo_loa_no, '')) <> '')),
  check (method = 'hmo' or (hmo_id is null and hmo_name is null and hmo_card_no is null and hmo_loa_no is null))
);
create index payments_patient_idx on public.payments (clinic_id, patient_id, paid_on desc);
create index payments_day_idx on public.payments (clinic_id, paid_on);

-- ---------------------------------------------------------------------------
-- Reminders
-- ---------------------------------------------------------------------------
create table public.reminder_rules (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  kind public.reminder_kind not null,
  -- Off until the owner turns it on.
  enabled boolean not null default false,
  -- appointment: days before the visit. vaccine_due: days before the due date.
  -- vaccine_overdue: days after the dose became overdue.
  days_offset integer not null default 1 check (days_offset between 0 and 60),
  template_text text not null check (char_length(btrim(template_text)) between 1 and 320),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid(),
  unique (clinic_id, kind)
);

-- Every message the reminder job tried to send. Written only by the job.
create table public.message_log (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  guardian_id uuid not null,
  patient_id uuid not null,
  kind public.reminder_kind not null,
  channel text not null default 'sms' check (channel in ('sms')),
  to_number text not null check (to_number ~ '^\+639\d{9}$'),
  body text not null check (char_length(body) between 1 and 640),
  provider text not null check (char_length(provider) <= 40),
  provider_message_id text check (char_length(provider_message_id) <= 120),
  status public.message_status not null default 'queued',
  error_code text check (char_length(error_code) <= 80),
  -- One message per event and guardian, however often the job runs.
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, dedupe_key),
  foreign key (guardian_id, clinic_id) references public.guardians (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id)
);
create index message_log_patient_idx on public.message_log (clinic_id, patient_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['price_items', 'hmos', 'charges', 'payments', 'reminder_rules', 'message_log'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger clinic_id_is_immutable before update on public.%I for each row execute function private.clinic_id_is_immutable()', t);
  end loop;
end $$;

-- Money rows are stamped by the server and never edited: the only change
-- allowed afterwards is voiding with a reason.
create or replace function private.guard_money()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  old_row jsonb;
  new_row jsonb;
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.deleted_at := null;
    new.void_reason := null;
    new.voided_by := null;
    if tg_table_name = 'payments' then
      new.received_by := auth.uid();
    end if;
    return new;
  end if;

  if old.deleted_at is not null then
    raise exception 'a voided entry cannot change' using errcode = '42501';
  end if;
  old_row := to_jsonb(old) - array['deleted_at', 'void_reason', 'voided_by', 'updated_at'];
  new_row := to_jsonb(new) - array['deleted_at', 'void_reason', 'voided_by', 'updated_at'];
  if tg_table_name = 'charges' then
    -- The generated line total is not filled in yet inside a BEFORE trigger.
    old_row := old_row - 'amount_centavos';
    new_row := new_row - 'amount_centavos';
  end if;
  if old_row <> new_row then
    raise exception 'charges and payments cannot be edited; void and enter again' using errcode = '42501';
  end if;
  if new.deleted_at is null or btrim(coalesce(new.void_reason, '')) = '' then
    raise exception 'voiding needs a reason' using errcode = '23514';
  end if;
  new.deleted_at := now();
  new.voided_by := auth.uid();
  return new;
end;
$$;
create trigger guard_money before insert or update on public.charges
  for each row execute function private.guard_money();
create trigger guard_money before insert or update on public.payments
  for each row execute function private.guard_money();

create or replace function private.stamp_reminder_rule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger stamp_reminder_rule before insert or update on public.reminder_rules
  for each row execute function private.stamp_reminder_rule();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.price_items enable row level security;
alter table public.hmos enable row level security;
alter table public.charges enable row level security;
alter table public.payments enable row level security;
alter table public.reminder_rules enable row level security;
alter table public.message_log enable row level security;

create policy price_items_select on public.price_items for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy price_items_insert on public.price_items for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));
create policy price_items_update on public.price_items for update to authenticated
  using (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));

create policy hmos_select on public.hmos for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy hmos_insert on public.hmos for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['owner', 'secretary']::public.clinic_role[]));
create policy hmos_update on public.hmos for update to authenticated
  using (public.has_clinic_role(clinic_id, array['owner', 'secretary']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner', 'secretary']::public.clinic_role[]));

create policy charges_select on public.charges for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy charges_insert on public.charges for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy charges_update on public.charges for update to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy payments_select on public.payments for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy payments_update on public.payments for update to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy reminder_rules_select on public.reminder_rules for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy reminder_rules_insert on public.reminder_rules for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));
create policy reminder_rules_update on public.reminder_rules for update to authenticated
  using (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));

-- Staff can read the log; only the reminder job (service role) writes it.
create policy message_log_select on public.message_log for select to authenticated
  using (public.is_clinic_member(clinic_id));

revoke all on public.price_items, public.hmos, public.charges, public.payments,
  public.reminder_rules, public.message_log from anon, authenticated;
grant select, insert, update on public.price_items, public.hmos, public.charges,
  public.payments, public.reminder_rules to authenticated;
grant select on public.message_log to authenticated;
grant select, insert, update on public.message_log to service_role;

-- ---------------------------------------------------------------------------
-- What the reminder job may read. Consent is checked here, in the database:
-- a guardian without recorded consent or without a mobile number never
-- appears, so the job cannot message them.
-- ---------------------------------------------------------------------------
create or replace function public.reminder_appointment_candidates(p_today date)
returns table (
  clinic_id uuid,
  clinic_name text,
  clinic_phone text,
  template_text text,
  appointment_id uuid,
  starts_at timestamptz,
  patient_id uuid,
  patient_first_name text,
  guardian_id uuid,
  guardian_mobile text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.phone, r.template_text, a.id, a.starts_at,
         p.id, p.first_name, g.id, g.mobile
  from public.reminder_rules r
  join public.clinics c on c.id = r.clinic_id and c.deleted_at is null
  join public.appointments a on a.clinic_id = r.clinic_id
    and a.deleted_at is null and a.status = 'booked'
    and (a.starts_at at time zone 'Asia/Manila')::date = p_today + r.days_offset
  join public.patients p on p.id = a.patient_id and p.deleted_at is null
  join public.patient_guardians pg on pg.patient_id = p.id and pg.deleted_at is null
  join public.guardians g on g.id = pg.guardian_id and g.deleted_at is null
    and g.reminder_consent and g.consent_recorded_at is not null and g.mobile is not null
  where r.kind = 'appointment' and r.enabled
$$;

-- Children of clinics with a vaccine reminder switched on, with their
-- consenting guardians. The job works out what is due from signed-off schedules.
create or replace function public.reminder_vaccine_candidates()
returns table (
  clinic_id uuid,
  clinic_name text,
  clinic_phone text,
  kind public.reminder_kind,
  days_offset integer,
  template_text text,
  patient_id uuid,
  patient_first_name text,
  patient_dob date,
  guardian_id uuid,
  guardian_mobile text,
  doses jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.phone, r.kind, r.days_offset, r.template_text,
         p.id, p.first_name, p.dob, g.id, g.mobile,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'id', i.id, 'vaccineCode', i.vaccine_code, 'givenOn', i.given_on,
             'verified', i.verified_at is not null))
           from public.immunizations i
           where i.patient_id = p.id and i.deleted_at is null
         ), '[]'::jsonb)
  from public.reminder_rules r
  join public.clinics c on c.id = r.clinic_id and c.deleted_at is null
  join public.patients p on p.clinic_id = r.clinic_id and p.deleted_at is null
  join public.patient_guardians pg on pg.patient_id = p.id and pg.deleted_at is null
  join public.guardians g on g.id = pg.guardian_id and g.deleted_at is null
    and g.reminder_consent and g.consent_recorded_at is not null and g.mobile is not null
  where r.kind in ('vaccine_due', 'vaccine_overdue') and r.enabled
$$;

revoke all on function public.reminder_appointment_candidates(date) from public, anon, authenticated;
revoke all on function public.reminder_vaccine_candidates() from public, anon, authenticated;
grant execute on function public.reminder_appointment_candidates(date) to service_role;
grant execute on function public.reminder_vaccine_candidates() to service_role;
