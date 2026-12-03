-- M1: clinics, staff, invites, doctor profiles, audit log, and the RLS helpers
-- every later table uses. See docs/ARCHITECTURE.md §3 and docs/DECISIONS.md D1–D3.

create type public.clinic_role as enum ('owner', 'doctor', 'secretary');
create type public.member_status as enum ('invited', 'active', 'removed');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  address text check (char_length(address) <= 300),
  phone text check (char_length(phone) <= 40),
  logo_path text,
  timezone text not null default 'Asia/Manila',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  deleted_at timestamptz
);

create table public.clinic_members (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  user_id uuid not null references auth.users (id),
  -- A member can hold several roles, e.g. an owner who is also a doctor (D1).
  roles public.clinic_role[] not null check (cardinality(roles) >= 1),
  status public.member_status not null default 'active',
  -- Name shown to colleagues; not patient data.
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  unique (clinic_id, user_id)
);
create index clinic_members_user_id_idx on public.clinic_members (user_id);

create table public.clinic_invites (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  email text not null check (email = lower(email) and email like '%_@_%'),
  roles public.clinic_role[] not null check (cardinality(roles) >= 1),
  -- Only the SHA-256 hash of the invite token is stored.
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid()
);
create index clinic_invites_clinic_id_idx on public.clinic_invites (clinic_id);

-- Owned by the doctor (user), shared across the clinics they work in (D3).
create table public.doctor_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 160),
  specialty text check (char_length(specialty) <= 120),
  prc_no text check (char_length(prc_no) <= 40),
  ptr_no text check (char_length(ptr_no) <= 40),
  s2_no text check (char_length(s2_no) <= 40),
  signature_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid()
);

-- Append-only record of clinical and security-relevant actions (CLAUDE.md rule 3).
-- `metadata` must never contain patient-identifying text; IDs and codes only.
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  actor_id uuid not null references auth.users (id) default auth.uid(),
  action text not null check (action in ('create', 'update', 'delete', 'view', 'print', 'export')),
  entity text not null check (entity ~ '^[a-z_]{1,60}$'),
  entity_id uuid,
  at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);
create index audit_log_clinic_at_idx on public.audit_log (clinic_id, at desc);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

create trigger set_updated_at before update on public.clinics
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.clinic_members
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.clinic_invites
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.doctor_profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS helper functions (used by every policy from here on)
-- SECURITY DEFINER so they can read clinic_members without recursing into its
-- own policies; they only ever answer about the calling user.
-- ---------------------------------------------------------------------------

create or replace function public.is_clinic_member(p_clinic_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_members m
    where m.clinic_id = p_clinic_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function public.has_clinic_role(p_clinic_id uuid, p_roles public.clinic_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_members m
    where m.clinic_id = p_clinic_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.roles && p_roles
  );
$$;

-- True when the caller and the given user are active members of a common clinic.
create or replace function public.shares_clinic_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_members mine
    join public.clinic_members theirs on theirs.clinic_id = mine.clinic_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = p_user_id
      and theirs.status = 'active'
  );
$$;

revoke all on function public.is_clinic_member(uuid) from public, anon;
revoke all on function public.has_clinic_role(uuid, public.clinic_role[]) from public, anon;
revoke all on function public.shares_clinic_with(uuid) from public, anon;
grant execute on function public.is_clinic_member(uuid) to authenticated;
grant execute on function public.has_clinic_role(uuid, public.clinic_role[]) to authenticated;
grant execute on function public.shares_clinic_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- audit_log is append-only for everyone, including privileged roles.
create or replace function private.audit_log_is_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end;
$$;

create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function private.audit_log_is_append_only();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.audit_log_is_append_only();

-- A clinic must always keep at least one active owner, and members cannot move
-- between clinics or users.
create or replace function private.protect_clinic_members()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.clinic_id <> old.clinic_id or new.user_id <> old.user_id then
    raise exception 'clinic_id and user_id cannot be changed' using errcode = '42501';
  end if;

  if old.status = 'active' and 'owner' = any (old.roles)
     and not (new.status = 'active' and 'owner' = any (new.roles)) then
    if not exists (
      select 1 from public.clinic_members m
      where m.clinic_id = old.clinic_id
        and m.id <> old.id
        and m.status = 'active'
        and 'owner' = any (m.roles)
    ) then
      raise exception 'a clinic must keep at least one active owner' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger protect_clinic_members before update on public.clinic_members
  for each row execute function private.protect_clinic_members();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.clinics enable row level security;
alter table public.clinic_members enable row level security;
alter table public.clinic_invites enable row level security;
alter table public.doctor_profiles enable row level security;
alter table public.audit_log enable row level security;

-- clinics: members read; owners edit. Created only through create_clinic().
-- No delete policy: clinics are never hard-deleted.
create policy clinics_select on public.clinics for select to authenticated
  using (public.is_clinic_member(id));
create policy clinics_update on public.clinics for update to authenticated
  using (public.has_clinic_role(id, array['owner']::public.clinic_role[]))
  with check (public.has_clinic_role(id, array['owner']::public.clinic_role[]));

-- clinic_members: members see their colleagues; owners manage roles and status.
-- Rows are created only through create_clinic() and accept_invite().
create policy clinic_members_select on public.clinic_members for select to authenticated
  using (public.is_clinic_member(clinic_id) or user_id = (select auth.uid()));
create policy clinic_members_update on public.clinic_members for update to authenticated
  using (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));

-- clinic_invites: owners only. Created through create_invite().
create policy clinic_invites_select on public.clinic_invites for select to authenticated
  using (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));
create policy clinic_invites_update on public.clinic_invites for update to authenticated
  using (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));

-- doctor_profiles: the doctor writes their own; colleagues in a shared clinic read (D3).
create policy doctor_profiles_select on public.doctor_profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.shares_clinic_with(user_id));
create policy doctor_profiles_insert on public.doctor_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy doctor_profiles_update on public.doctor_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- audit_log: any member writes rows as themselves; owners read. Never updated or deleted.
create policy audit_log_insert on public.audit_log for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and actor_id = (select auth.uid()));
create policy audit_log_select on public.audit_log for select to authenticated
  using (public.has_clinic_role(clinic_id, array['owner']::public.clinic_role[]));

-- Table privileges: the anon role gets nothing; authenticated gets only what
-- the policies above can allow.
revoke all on public.clinics, public.clinic_members, public.clinic_invites,
  public.doctor_profiles, public.audit_log from anon, authenticated;
grant select, update (name, address, phone, logo_path, timezone, settings)
  on public.clinics to authenticated;
grant select, update (roles, status, display_name) on public.clinic_members to authenticated;
grant select, update (revoked_at) on public.clinic_invites to authenticated;
grant select, insert (user_id, full_name, specialty, prc_no, ptr_no, s2_no, signature_path),
  update (user_id, full_name, specialty, prc_no, ptr_no, s2_no, signature_path)
  on public.doctor_profiles to authenticated;
grant select, insert (clinic_id, action, entity, entity_id, metadata)
  on public.audit_log to authenticated;

-- ---------------------------------------------------------------------------
-- RPCs for the multi-row operations
-- ---------------------------------------------------------------------------

-- Creates a clinic and makes the caller its owner (and doctor, if they say so).
create or replace function public.create_clinic(
  p_name text,
  p_display_name text,
  p_is_doctor boolean default false,
  p_address text default null,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_clinic uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  insert into public.clinics (name, address, phone, created_by)
  values (btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_phone), ''), v_user)
  returning id into v_clinic;

  insert into public.clinic_members (clinic_id, user_id, roles, status, display_name, created_by)
  values (
    v_clinic,
    v_user,
    case when p_is_doctor
      then array['owner', 'doctor']::public.clinic_role[]
      else array['owner']::public.clinic_role[]
    end,
    'active',
    btrim(p_display_name),
    v_user
  );

  insert into public.audit_log (clinic_id, actor_id, action, entity, entity_id)
  values (v_clinic, v_user, 'create', 'clinics', v_clinic);

  return v_clinic;
end;
$$;

-- Owner invites a person by email. Returns the one-time token (shown once in
-- the app as an invite link); only its hash is stored.
create or replace function public.create_invite(
  p_clinic_id uuid,
  p_email text,
  p_roles public.clinic_role[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_invite uuid;
begin
  if not public.has_clinic_role(p_clinic_id, array['owner']::public.clinic_role[]) then
    raise exception 'only a clinic owner can invite staff' using errcode = '42501';
  end if;
  if p_roles is null or cardinality(p_roles) < 1 then
    raise exception 'at least one role is required' using errcode = '22023';
  end if;

  -- A new invite replaces any pending invite for the same email.
  update public.clinic_invites
  set revoked_at = now()
  where clinic_id = p_clinic_id and email = lower(btrim(p_email))
    and accepted_at is null and revoked_at is null;

  insert into public.clinic_invites (clinic_id, email, roles, token_hash, expires_at, created_by)
  values (
    p_clinic_id,
    lower(btrim(p_email)),
    p_roles,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    now() + interval '7 days',
    v_user
  )
  returning id into v_invite;

  insert into public.audit_log (clinic_id, actor_id, action, entity, entity_id)
  values (p_clinic_id, v_user, 'create', 'clinic_invites', v_invite);

  return v_token;
end;
$$;

-- What an invited person may see before accepting: clinic name and roles only.
create or replace function public.get_invite(p_token text)
returns table (clinic_name text, roles public.clinic_role[], email_matches boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, i.roles, i.email = lower(coalesce((select auth.jwt()) ->> 'email', ''))
  from public.clinic_invites i
  join public.clinics c on c.id = i.clinic_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now();
$$;

-- The signed-in user accepts an invite addressed to their own email.
create or replace function public.accept_invite(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invite public.clinic_invites%rowtype;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  select * into v_invite
  from public.clinic_invites i
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if not found or v_invite.accepted_at is not null or v_invite.revoked_at is not null
     or v_invite.expires_at <= now() then
    raise exception 'this invite is no longer valid' using errcode = '22023';
  end if;
  if v_invite.email <> v_email then
    raise exception 'this invite was sent to a different email address' using errcode = '42501';
  end if;

  insert into public.clinic_members (clinic_id, user_id, roles, status, display_name, created_by)
  values (v_invite.clinic_id, v_user, v_invite.roles, 'active', btrim(p_display_name), v_invite.created_by)
  on conflict (clinic_id, user_id) do update
    set roles = excluded.roles, status = 'active', display_name = excluded.display_name;

  update public.clinic_invites
  set accepted_at = now(), accepted_by = v_user
  where id = v_invite.id;

  insert into public.audit_log (clinic_id, actor_id, action, entity, entity_id)
  values (v_invite.clinic_id, v_user, 'update', 'clinic_invites', v_invite.id);

  return v_invite.clinic_id;
end;
$$;

revoke all on function public.create_clinic(text, text, boolean, text, text) from public, anon;
revoke all on function public.create_invite(uuid, text, public.clinic_role[]) from public, anon;
revoke all on function public.get_invite(text) from public, anon;
revoke all on function public.accept_invite(text, text) from public, anon;
grant execute on function public.create_clinic(text, text, boolean, text, text) to authenticated;
grant execute on function public.create_invite(uuid, text, public.clinic_role[]) to authenticated;
grant execute on function public.get_invite(text) to authenticated;
grant execute on function public.accept_invite(text, text) to authenticated;
