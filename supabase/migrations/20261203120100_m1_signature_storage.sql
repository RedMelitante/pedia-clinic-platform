-- Private bucket for doctors' signature images (docs/ARCHITECTURE.md §6).
-- Files live at `<user_id>/<file>`; only the doctor can read or write their own.
-- Files are served through short-lived signed URLs, never public URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signatures', 'signatures', false, 524288, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy signatures_select on storage.objects for select to authenticated
  using (bucket_id = 'signatures' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy signatures_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'signatures' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy signatures_update on storage.objects for update to authenticated
  using (bucket_id = 'signatures' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'signatures' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy signatures_delete on storage.objects for delete to authenticated
  using (bucket_id = 'signatures' and (storage.foldername(name))[1] = (select auth.uid())::text);
