-- الخطوة 2: policy القراءة العامة
create policy "public_read_images" on storage.objects
for select using (
  bucket_id in ('avatars','post-images','portfolio-assets')
);

-- الخطوة 3: policy الرفع
create policy "users_insert_own_folder" on storage.objects
for insert to authenticated with check (
  bucket_id in ('avatars','post-images','portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- الخطوة 4: policy التعديل
create policy "users_update_own_folder" on storage.objects
for update to authenticated using (
  bucket_id in ('avatars','post-images','portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id in ('avatars','post-images','portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- الخطوة 5: policy المسح
create policy "users_delete_own_folder" on storage.objects
for delete to authenticated using (
  bucket_id in ('avatars','post-images','portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
);
