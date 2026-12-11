-- 1) Create the 3 storage buckets
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('post-images', 'post-images', true),
  ('portfolio-assets', 'portfolio-assets', true)
on conflict (id) do nothing;

-- 2) Security plan: anyone can view, only the owner can change
create policy "Public read access"
on storage.objects for select
using (bucket_id in ('avatars', 'post-images', 'portfolio-assets'));

create policy "Users upload to own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('avatars', 'post-images', 'portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users update own files"
on storage.objects for update to authenticated
using (
  bucket_id in ('avatars', 'post-images', 'portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users delete own files"
on storage.objects for delete to authenticated
using (
  bucket_id in ('avatars', 'post-images', 'portfolio-assets')
  and (storage.foldername(name))[1] = auth.uid()::text
);
