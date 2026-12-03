-- M9 security review: two-step sign-in is now enforced in the database too
-- (docs/DECISIONS.md D15, D61). Until now only the app checked it.
--
-- An owner or doctor whose session has not passed the second step (the
-- session is not "aal2") is treated as a non-member by every RLS policy and
-- storage policy that uses these two helpers. Secretaries are not required
-- to use two-step sign-in, so they are unaffected.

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
      and (
        not (m.roles && array['owner', 'doctor']::public.clinic_role[])
        or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      )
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
      and (
        not (m.roles && array['owner', 'doctor']::public.clinic_role[])
        or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      )
  );
$$;

-- Before the second step a user must still be able to see which clinics they
-- belong to (name, address and phone only), so the app can show the clinic
-- list and send them to the two-step page.
create or replace function public.is_listed_member(p_clinic_id uuid)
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
revoke all on function public.is_listed_member(uuid) from public, anon;
grant execute on function public.is_listed_member(uuid) to authenticated;

drop policy clinics_select on public.clinics;
create policy clinics_select on public.clinics for select to authenticated
  using (public.is_listed_member(id));
