insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('admin-profile-photos','admin-profile-photos',true,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;

create policy "Admins manage their own profile photos"
on storage.objects for all to authenticated
using (
  bucket_id='admin-profile-photos'
  and (storage.foldername(name))[1]=auth.uid()::text
  and auth.jwt()->'app_metadata'->>'role'='admin'
)
with check (
  bucket_id='admin-profile-photos'
  and (storage.foldername(name))[1]=auth.uid()::text
  and auth.jwt()->'app_metadata'->>'role'='admin'
);
