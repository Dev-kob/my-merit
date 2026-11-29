-- Private bucket for transfer slips. Path convention: <donor uid>/<uuid>.<ext>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slips', 'slips', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

create policy "donor uploads own slip" on storage.objects for insert to authenticated
  with check (bucket_id = 'slips' and ((storage.foldername(name))[1] = auth.uid()::text or private.is_staff()));

create policy "own or staff reads slip" on storage.objects for select to authenticated
  using (bucket_id = 'slips' and ((storage.foldername(name))[1] = auth.uid()::text or private.is_staff()));
