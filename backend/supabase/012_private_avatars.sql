-- Run after 011. Profile images are private, accessible only to their owner.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('sf-private-avatars','sf-private-avatars',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists sf_avatar_read on storage.objects;
create policy sf_avatar_read on storage.objects for select to authenticated using(bucket_id='sf-private-avatars' and name=(select auth.uid())::text||'/avatar');
drop policy if exists sf_avatar_insert on storage.objects;
create policy sf_avatar_insert on storage.objects for insert to authenticated with check(bucket_id='sf-private-avatars' and name=(select auth.uid())::text||'/avatar');
drop policy if exists sf_avatar_update on storage.objects;
create policy sf_avatar_update on storage.objects for update to authenticated using(bucket_id='sf-private-avatars' and name=(select auth.uid())::text||'/avatar') with check(bucket_id='sf-private-avatars' and name=(select auth.uid())::text||'/avatar');
drop policy if exists sf_avatar_delete on storage.objects;
create policy sf_avatar_delete on storage.objects for delete to authenticated using(bucket_id='sf-private-avatars' and name=(select auth.uid())::text||'/avatar');
commit;
