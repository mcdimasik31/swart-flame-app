-- Apply after 024. No changes to existing account IDs or ledger.
begin;
create table if not exists public.sf_live_signal(
 user_id uuid primary key references auth.users(id) on delete cascade, revision bigint not null default 1
);
alter table public.sf_live_signal enable row level security;
revoke all on public.sf_live_signal from public,anon,authenticated;
grant select on public.sf_live_signal to authenticated;
grant all on public.sf_live_signal to service_role;
drop policy if exists sf_live_own on public.sf_live_signal;
create policy sf_live_own on public.sf_live_signal for select to authenticated using(user_id=(select auth.uid()));
create table if not exists public.sf_feed_signal(singleton boolean primary key check(singleton),revision bigint not null default 1);
insert into public.sf_feed_signal values(true,1) on conflict do nothing;
alter table public.sf_feed_signal enable row level security;
revoke all on public.sf_feed_signal from public,anon,authenticated;
grant select on public.sf_feed_signal to anon,authenticated;
grant all on public.sf_feed_signal to service_role;
drop policy if exists sf_feed_signal_read on public.sf_feed_signal;
create policy sf_feed_signal_read on public.sf_feed_signal for select to anon,authenticated using(true);
create or replace function public.sf_signal_user(p_uid uuid) returns void language sql security definer set search_path='' as $$
 insert into public.sf_live_signal(user_id) values(p_uid) on conflict(user_id) do update set revision=public.sf_live_signal.revision+1;
$$;
create or replace function public.sf_signal_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then perform public.sf_signal_user(new.recipient);
 elsif new.read_at is distinct from old.read_at then perform public.sf_signal_user(new.sender);
 elsif new.body is distinct from old.body or new.hidden is distinct from old.hidden then perform public.sf_signal_user(new.sender);perform public.sf_signal_user(new.recipient);end if;
 return new;
end;$$;
drop trigger if exists sf_signal_message on public.sf_evo_messages;
create trigger sf_signal_message after insert or update on public.sf_evo_messages for each row execute function public.sf_signal_message();
create or replace function public.sf_signal_feed() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.sf_feed_signal set revision=revision+1 where singleton;return null;end;$$;
drop trigger if exists sf_signal_feed on public.sf_studio_posts;
create trigger sf_signal_feed after insert or update or delete on public.sf_studio_posts for each statement execute function public.sf_signal_feed();
do $$ declare t text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables) then
 foreach t in array array['sf_live_signal','sf_feed_signal'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;
 end loop;end if;
end $$;
-- Attachments are private. Reservations limit upload abuse even before sending.
create table if not exists public.sf_chat_media(
 id uuid primary key, sender uuid not null references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade,
 path text unique not null, kind text not null check(kind in ('image','video','voice')),
 mime text not null, bytes integer not null check(bytes between 1 and 20971520),
 created_at timestamptz not null default now()
);
create index if not exists sf_chat_media_sender_time on public.sf_chat_media(sender,created_at desc);
alter table public.sf_chat_media enable row level security;
revoke all on public.sf_chat_media from public,anon,authenticated;
grant all on public.sf_chat_media to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('sf-chat-private','sf-chat-private',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','audio/mp4','audio/m4a','audio/x-m4a'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create or replace function public.sf_chat_reserve(p_other uuid,p_id uuid,p_kind text,p_mime text,p_bytes int) returns text
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); ext text; obj text; previous public.sf_chat_media%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('sf-media:'||uid::text,0));
 if public.sf_restricted(uid,'communication') or not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 ext:=case when p_kind='image' then case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end
 when p_kind='video' and p_mime='video/mp4' then 'mp4' when p_kind='voice' and p_mime in ('audio/mp4','audio/m4a','audio/x-m4a') then 'm4a' end;
 if p_id is null or ext is null or p_bytes is null or p_bytes not between 1 and (case p_kind when 'image' then 6291456 when 'voice' then 5242880 else 20971520 end) then raise exception 'Invalid attachment';end if;
 obj:=uid::text||'/'||p_id::text||'.'||ext;
 select * into previous from public.sf_chat_media where id=p_id;
 if found then
 if previous.sender=uid and previous.recipient=p_other and previous.path=obj and previous.bytes=p_bytes and previous.mime=p_mime then return obj;end if;
 raise exception 'Invalid reservation';end if;
 if exists(select 1 from public.sf_evo_messages where id=p_id) then raise exception 'Message ID already used';end if;
 if (select count(*) from public.sf_chat_media where sender=uid and created_at>now()-interval '1 day')>=25 or
 (select coalesce(sum(bytes),0) from public.sf_chat_media where sender=uid and created_at>now()-interval '1 day')+p_bytes>52428800 then raise exception 'Attachment limit' using errcode='PT429';end if;
 insert into public.sf_chat_media(id,sender,recipient,path,kind,mime,bytes) values(p_id,uid,p_other,obj,p_kind,p_mime,p_bytes);
 return obj;
end;$$;
create or replace function public.sf_chat_object_write(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.sf_chat_media a where a.path=p_path and a.sender=auth.uid() and a.created_at>now()-interval '15 minutes' and not public.sf_restricted(a.sender,'communication') and public.sf_evo_friend(a.sender,a.recipient) and not exists(select 1 from public.sf_evo_messages m where m.id=a.id));
$$;
create or replace function public.sf_chat_object_read(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.sf_chat_media a join public.sf_evo_messages m on m.id=a.id and m.sender=a.sender and m.recipient=a.recipient and not m.hidden
 where a.path=p_path and auth.uid() in(a.sender,a.recipient) and public.sf_evo_friend(a.sender,a.recipient));
$$;
drop policy if exists sf_chat_private_write on storage.objects;
create policy sf_chat_private_write on storage.objects for insert to authenticated with check(bucket_id='sf-chat-private' and public.sf_chat_object_write(name));
drop policy if exists sf_chat_private_read on storage.objects;
create policy sf_chat_private_read on storage.objects for select to authenticated using(bucket_id='sf-chat-private' and public.sf_chat_object_read(name));
alter table public.sf_evo_messages add column if not exists edited_at timestamptz;
create or replace function public.sf_chat_send_media(p_other uuid,p_id uuid,p_body text default '') returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); a public.sf_chat_media%rowtype;
begin
 select * into a from public.sf_chat_media where id=p_id and sender=uid and recipient=p_other;
 if not found or not exists(select 1 from storage.objects where bucket_id='sf-chat-private' and name=a.path and case when metadata->>'size' ~ '^[0-9]{1,9}$' then (metadata->>'size')::bigint=a.bytes else false end) then raise exception 'Attachment unavailable';end if;
 perform public.sf_evo_send(p_other,p_id,case when coalesce(btrim(p_body),'')='' then case a.kind when 'image' then 'Фотография' when 'video' then 'Видео' else 'Голосовое сообщение' end else p_body end);
end;$$;
create or replace function public.sf_chat_v3(p_other uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 update public.sf_evo_messages set read_at=now() where sender=p_other and recipient=uid and read_at is null and not hidden;
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at,r.id),'[]'::jsonb) from (
 select m.id,m.sender,m.body,m.created_at,m.read_at,m.edited_at,a.kind as media_kind,a.path as media_path
 from public.sf_evo_messages m left join public.sf_chat_media a on a.id=m.id and a.sender=m.sender and a.recipient=m.recipient
 where least(m.sender,m.recipient)=least(uid,p_other) and greatest(m.sender,m.recipient)=greatest(uid,p_other) and not m.hidden order by m.created_at desc,m.id desc limit 100) r);
end;$$;
create or replace function public.sf_chat_edit(p_id uuid,p_body text,p_delete boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if public.sf_restricted(uid,'communication') then raise exception 'Communication restricted' using errcode='42501';end if;
 if p_delete then update public.sf_evo_messages set hidden=true where id=p_id and sender=uid and not hidden and public.sf_evo_friend(uid,recipient);
 else
 if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'Invalid message';end if;
 update public.sf_evo_messages set body=btrim(p_body),edited_at=now() where id=p_id and sender=uid and not hidden and created_at>now()-interval '24 hours' and public.sf_evo_friend(uid,recipient);
 end if;
 if not found then raise exception 'Message unavailable' using errcode='42501';end if;
end;$$;
-- Operational controls: only A+ changes the global maintenance flag.
create table if not exists public.sf_runtime_control(singleton boolean primary key check(singleton),maintenance boolean not null default false,message text not null default '' check(char_length(message)<=500));
insert into public.sf_runtime_control(singleton) values(true) on conflict do nothing;
alter table public.sf_runtime_control enable row level security;
revoke all on public.sf_runtime_control from public,anon,authenticated;
grant all on public.sf_runtime_control to service_role;
create or replace function public.sf_runtime_get() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('maintenance',maintenance,'message',message) from public.sf_runtime_control where singleton;
$$;
create or replace function public.sf_runtime_set(p_enabled boolean,p_message text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 if not public.sf_is_studio_owner() then raise exception 'A+ required' using errcode='42501';end if;
 update public.sf_runtime_control set maintenance=p_enabled,message=coalesce(p_message,'') where singleton;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'maintenance:'||p_enabled::text,'app');
end;$$;
create or replace function public.sf_require_verified() returns uuid language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'Verified account required' using errcode='42501';end if;
 if public.sf_restricted(uid,'account') then raise exception 'Account restricted' using errcode='42501';end if;
 if exists(select 1 from public.sf_runtime_control where singleton and maintenance) and not public.sf_is_creator() then raise exception 'Maintenance' using errcode='PT503';end if;
 return uid;
end;$$;
create or replace function public.sf_runtime_diagnostics() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return jsonb_build_object('can_manage',public.sf_is_studio_owner(),'server_at',now(),'queued',(select count(*) from public.sf_notices where push_state='queued'),'failed',(select count(*) from public.sf_notices where push_state='failed'),'realtime',exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='sf_live_signal'),'restrictions',(select count(*) from public.sf_account_restrictions where until_at is null or until_at>now()));
end;$$;
-- Story view count is unique per signed-in account; identities are not disclosed.
create table if not exists public.sf_story_views(post_id uuid references public.sf_studio_posts(id) on delete cascade,user_id uuid references auth.users(id) on delete cascade,primary key(post_id,user_id));
alter table public.sf_story_views enable row level security;
revoke all on public.sf_story_views from public,anon,authenticated;
grant all on public.sf_story_views to service_role;
create or replace function public.sf_story_seen(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if exists(select 1 from public.sf_studio_posts where id=p_id and published_at<=now() and story_until>now()) then insert into public.sf_story_views values(p_id,uid) on conflict do nothing;end if;
end;$$;
create or replace function public.sf_story_count(p_id uuid) returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from public.sf_story_views v join public.sf_studio_posts p on p.id=v.post_id where p.id=p_id and p.published_at<=now() and p.story_until>now();
$$;
revoke all on function public.sf_signal_user(uuid),public.sf_signal_message(),public.sf_signal_feed(),public.sf_chat_reserve(uuid,uuid,text,text,int),public.sf_chat_object_write(text),public.sf_chat_object_read(text),public.sf_chat_send_media(uuid,uuid,text),public.sf_chat_v3(uuid),public.sf_chat_edit(uuid,text,boolean),public.sf_runtime_get(),public.sf_runtime_set(boolean,text),public.sf_runtime_diagnostics(),public.sf_story_seen(uuid),public.sf_story_count(uuid) from public,anon,authenticated;
grant execute on function public.sf_chat_reserve(uuid,uuid,text,text,int),public.sf_chat_object_write(text),public.sf_chat_object_read(text),public.sf_chat_send_media(uuid,uuid,text),public.sf_chat_v3(uuid),public.sf_chat_edit(uuid,text,boolean),public.sf_runtime_set(boolean,text),public.sf_runtime_diagnostics(),public.sf_story_seen(uuid) to authenticated;
grant execute on function public.sf_runtime_get(),public.sf_story_count(uuid) to anon,authenticated;
-- Shared lease for Edge webhook and existing scheduled worker.
alter table public.sf_notices add column if not exists push_lease uuid;
alter table public.sf_notices add column if not exists push_lease_until timestamptz;
create or replace function public.sf_push_claim(p_id uuid,p_lease uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n public.sf_notices%rowtype;
begin
 if p_lease is null then raise exception 'Lease required';end if;
 update public.sf_notices set push_lease=p_lease,push_lease_until=now()+interval '2 minutes'
 where id=p_id and push_state='queued' and acknowledged_at is null and dismissed_at is null and created_at>now()-interval '7 days'
 and (push_lease_until is null or push_lease_until<=now()) returning * into n;
 if not found then return null;end if;
 return (select jsonb_build_object('id',n.id,'kind',n.kind,'device_token',d.token,'sound_version',coalesce(d.sound_version,1),'public_post_title',p.title,'public_post_body',left(p.body,160),'public_post_image',p.image)
 from (select 1) x left join lateral (select token,sound_version from public.sf_devices where user_id=n.user_id order by updated_at desc limit 1) d on true
 left join public.sf_notice_campaigns c on c.id=n.campaign_id left join public.sf_studio_posts p on p.id=c.post_id and p.published_at<=now() and (p.story_until is null or p.story_until>now()));
end;$$;
create or replace function public.sf_push_finish(p_id uuid,p_lease uuid,p_state text,p_ticket text,p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_lease is null or p_state is null or p_state not in ('sent','failed') or (p_state='sent' and (coalesce(p_ticket,'')='' or coalesce(p_token,'')='')) then raise exception 'Invalid delivery result';end if;
 update public.sf_notices set push_state=p_state,push_ticket=case when p_state='sent' then p_ticket end,push_token=case when p_state='sent' then p_token end,push_at=case when p_state='sent' then now() end,push_lease=null,push_lease_until=null
 where id=p_id and push_state='queued' and push_lease=p_lease;
 return found;
end;$$;
revoke all on function public.sf_push_claim(uuid,uuid),public.sf_push_finish(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.sf_push_claim(uuid,uuid),public.sf_push_finish(uuid,uuid,text,text,text) to service_role;
-- Reversible deletion keeps the post ID, comments, reactions and media.
alter table public.sf_studio_posts add column if not exists archived_at timestamptz;
alter table public.sf_studio_posts add column if not exists archived_published_at timestamptz;
create table if not exists public.sf_post_versions(
 id uuid primary key default gen_random_uuid(),post_id uuid not null references public.sf_studio_posts(id) on delete cascade,
 snapshot jsonb not null,created_at timestamptz not null default clock_timestamp(),actor uuid references auth.users(id) on delete set null,edit_tx bigint
);
alter table public.sf_post_versions add column if not exists edit_tx bigint;
create unique index if not exists sf_post_versions_tx on public.sf_post_versions(post_id,edit_tx) where edit_tx is not null;
create index if not exists sf_post_versions_recent on public.sf_post_versions(post_id,created_at desc,id);
alter table public.sf_post_versions enable row level security;
revoke all on public.sf_post_versions from public,anon,authenticated;
grant all on public.sf_post_versions to service_role;
create or replace function public.sf_post_version_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.archived_at is not null and new.archived_at is not null and new is distinct from old then raise exception 'Restore archived post first' using errcode='42501';end if;
 if old.archived_at is null and new.archived_at is null and (old.title,old.body,old.image,old.gallery,old.video,old.kind,old.pinned,old.published_at,old.event_at,old.story_until) is distinct from (new.title,new.body,new.image,new.gallery,new.video,new.kind,new.pinned,new.published_at,new.event_at,new.story_until) then
 insert into public.sf_post_versions(post_id,snapshot,actor,edit_tx) values(old.id,to_jsonb(old),auth.uid(),txid_current()) on conflict do nothing;
 delete from public.sf_post_versions where id in(select id from public.sf_post_versions where post_id=old.id order by created_at desc,id desc offset 20);
 end if;
 return new;
end;$$;
drop trigger if exists sf_post_version_guard on public.sf_studio_posts;
create trigger sf_post_version_guard before update on public.sf_studio_posts for each row execute function public.sf_post_version_guard();
create or replace function public.sf_studio_delete_post(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 update public.sf_studio_posts set archived_at=now(),archived_published_at=published_at,published_at='infinity'::timestamptz where id=p_id and archived_at is null;
 if found then insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'post:ARCHIVE',p_id::text);end if;
end;$$;
create or replace function public.sf_studio_posts_all() returns setof public.sf_studio_posts language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_studio_posts where archived_at is null order by published_at desc limit 200;end;$$;
create or replace function public.sf_post_trash() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.archived_at desc),'[]'::jsonb) from (select id,title,archived_at,archived_published_at as published_at from public.sf_studio_posts where archived_at is not null order by archived_at desc limit 200) r);
end;$$;
create or replace function public.sf_post_restore(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 update public.sf_studio_posts set published_at=archived_published_at,archived_at=null,archived_published_at=null where id=p_id and archived_at is not null and archived_published_at is not null;
 if not found then raise exception 'Post unavailable';end if;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'post:RESTORE',p_id::text);
end;$$;
create or replace function public.sf_post_history(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'created_at',created_at,'title',snapshot->>'title','body',snapshot->>'body') order by created_at desc,id desc),'[]'::jsonb) from public.sf_post_versions where post_id=p_id);
end;$$;
create or replace function public.sf_post_version_restore(p_id uuid,p_version uuid) returns void language plpgsql security definer set search_path='' as $$
declare v public.sf_studio_posts%rowtype;
begin
 perform public.sf_require_creator();
 select (jsonb_populate_record(null::public.sf_studio_posts,snapshot)).* into v from public.sf_post_versions where id=p_version and post_id=p_id;
 if not found then raise exception 'Version unavailable';end if;
 update public.sf_studio_posts set title=v.title,body=v.body,kind=v.kind,image=v.image,gallery=v.gallery,video=v.video,pinned=v.pinned,published_at=v.published_at,event_at=v.event_at,story_until=v.story_until where id=p_id and archived_at is null;
 if not found then raise exception 'Post unavailable';end if;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'post:VERSION_RESTORE',p_id::text);
end;$$;
revoke all on function public.sf_post_version_guard(),public.sf_studio_delete_post(uuid),public.sf_studio_posts_all(),public.sf_post_trash(),public.sf_post_restore(uuid),public.sf_post_history(uuid),public.sf_post_version_restore(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sf_studio_delete_post(uuid),public.sf_studio_posts_all(),public.sf_post_trash(),public.sf_post_restore(uuid),public.sf_post_history(uuid),public.sf_post_version_restore(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
