-- Private bucket for transcripts and diplomas. A member can add a file to their own folder and never list or read others.
-- Moderators read through short-lived signed links. Files are deleted the moment a decision is made.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification', 'verification', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'application/json'])
on conflict do nothing;
create policy "own folder upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "moderators read" on storage.objects for select to authenticated using (bucket_id = 'verification' and public.is_moderator());
create policy "moderators delete" on storage.objects for delete to authenticated using (bucket_id = 'verification' and public.is_moderator());
