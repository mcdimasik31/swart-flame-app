-- Apply after 023. Additive migration; existing content and account IDs are preserved.
begin;
create table if not exists public.sf_account_restrictions(
 user_id uuid primary key references auth.users(id) on delete cascade,
 scope text not null check(scope in ('account','communication')),
 until_at timestamptz, reason text not null check(char_length(reason) between 3 and 500),
 actor uuid references auth.users(id) on delete set null, created_at timestamptz not null default now()
);
alter table public.sf_account_restrictions enable row level security;
revoke all on public.sf_account_restrictions from public,anon,authenticated;
grant all on public.sf_account_restrictions to service_role;
create or replace function public.sf_restricted(p_uid uuid,p_scope text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.sf_account_restrictions where user_id=p_uid
 and (until_at is null or until_at>now()) and (scope='account' or scope=p_scope));
$$;
create or replace function public.sf_require_verified() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then
 raise exception 'Verified account required' using errcode='42501';end if;
 if public.sf_restricted(uid,'account') then raise exception 'Account restricted' using errcode='42501';end if;
 return uid;
end;$$;
create or replace function public.sf_is_creator() returns boolean
language sql stable security definer set search_path='' as $$
 select not public.sf_restricted(auth.uid(),'account') and exists(select 1 from public.sf_profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and p.role='creator' and u.email_confirmed_at is not null);
$$;
create or replace function public.sf_require_creator() returns void
language plpgsql security definer set search_path='' as $$
begin if not public.sf_is_creator() then raise exception 'Creator access required' using errcode='42501';end if;end;$$;
create or replace function public.sf_my_restriction() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('scope',scope,'until_at',until_at,'reason',reason) from public.sf_account_restrictions where user_id=auth.uid() and (until_at is null or until_at>now())),'null'::jsonb);
$$;
create or replace function public.sf_restriction_admin(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return coalesce((select jsonb_build_object('scope',scope,'until_at',until_at,'reason',reason) from public.sf_account_restrictions where user_id=p_uid and (until_at is null or until_at>now())),'null'::jsonb);
end;$$;
create or replace function public.sf_restriction_set(p_uid uuid,p_scope text,p_days int,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare target_role text;
begin
 perform public.sf_require_creator();
 perform pg_advisory_xact_lock(74005120);
 select role into target_role from public.sf_profiles where id=p_uid for update;
 if not found or p_uid=auth.uid() or (target_role='creator' and not public.sf_is_studio_owner()) or exists(select 1 from public.sf_studio_owner where user_id=p_uid) then raise exception 'Protected member' using errcode='42501';end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'Reason required';end if;
 if p_scope='clear' then delete from public.sf_account_restrictions where user_id=p_uid;
 elsif p_scope in ('account','communication') and p_days between 0 and 365 then
 insert into public.sf_account_restrictions(user_id,scope,until_at,reason,actor) values(p_uid,p_scope,case when p_days=0 then null else now()+make_interval(days=>p_days) end,btrim(p_reason),auth.uid())
 on conflict(user_id) do update set scope=excluded.scope,until_at=excluded.until_at,reason=excluded.reason,actor=excluded.actor,created_at=now();
 else raise exception 'Invalid restriction';end if;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'restriction:'||p_scope,p_uid::text);
end;$$;
-- Block communication at the table boundary, including older clients.
create or replace function public.sf_guard_communication() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if public.sf_restricted(auth.uid(),'communication') then raise exception 'Communication restricted' using errcode='42501';end if;
 return new;
end;$$;
drop trigger if exists sf_comments_guard on public.sf_comments;
create trigger sf_comments_guard before insert on public.sf_comments for each row execute function public.sf_guard_communication();
drop trigger if exists sf_messages_guard on public.sf_evo_messages;
create trigger sf_messages_guard before insert on public.sf_evo_messages for each row execute function public.sf_guard_communication();
alter table public.sf_comments add column if not exists edited_at timestamptz;
create or replace function public.sf_comment_edit(p_id uuid,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if public.sf_restricted(uid,'communication') then raise exception 'Communication restricted' using errcode='42501';end if;
 if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'Invalid comment';end if;
 update public.sf_comments set body=btrim(p_body),edited_at=now() where id=p_id and user_id=uid and state='approved' and created_at>now()-interval '24 hours';
 if not found then raise exception 'Comment unavailable' using errcode='42501';end if;
end;$$;
create or replace function public.sf_comments_thread(p_post uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with roots as (
 select c.id,c.body,c.state,c.pinned,c.created_at,c.user_id,c.parent_id,c.edited_at
 from public.sf_comments c join public.sf_studio_posts s on s.id=c.post_id
 where c.post_id=p_post and c.parent_id is null and s.published_at<=now()
 and (c.state='approved' or c.user_id=auth.uid())
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=auth.uid() and b.target=c.user_id) or (b.blocker=c.user_id and b.target=auth.uid()))
 order by c.pinned desc,c.created_at desc,c.id limit 50
 ), rows as (
 select * from roots
 union all
 select child.id,child.body,child.state,child.pinned,child.created_at,child.user_id,child.parent_id,child.edited_at from roots root
 cross join lateral (select c.* from public.sf_comments c where c.parent_id=root.id and c.post_id=p_post and root.state='approved'
 and (c.state='approved' or c.user_id=auth.uid())
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=auth.uid() and b.target=c.user_id) or (b.blocker=c.user_id and b.target=auth.uid()))
 order by c.created_at,c.id limit 20) child
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'display_name',p.display_name,'body',r.body,'state',r.state,'pinned',r.pinned,'created_at',r.created_at,'own',coalesce(r.user_id=auth.uid(),false),'creator',p.role='creator','parent_id',r.parent_id,'edited_at',r.edited_at) order by r.pinned desc,r.created_at desc,r.id),'[]'::jsonb)
 from rows r join public.sf_profiles p on p.id=r.user_id;
$$;

-- Media uses the old image as cover for clients before 39; one transaction saves the whole post.
alter table public.sf_studio_posts add column if not exists gallery text[] not null default '{}';
alter table public.sf_studio_posts add column if not exists video text not null default '';
create or replace function public.sf_studio_save_post_v3(p_id uuid,p_kind text,p_title text,p_body text,p_image text,p_publish_at timestamptz,p_pinned boolean,p_event_at timestamptz,p_story boolean,p_gallery text[],p_video text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform public.sf_require_creator();
 if p_gallery is null or cardinality(p_gallery)>5 or exists(select 1 from unnest(p_gallery) x where x is null or char_length(x)>2000 or x not like 'https://%') or p_video is null or char_length(p_video)>2000 or (p_video<>'' and p_video not like 'https://%/storage/v1/object/public/sf-post-video/%.mp4') then raise exception 'Invalid media';end if;
 result:=public.sf_studio_save_post_v2(p_id,p_kind,p_title,p_body,p_image,p_publish_at,p_pinned,p_event_at,p_story);
 update public.sf_studio_posts set gallery=p_gallery,video=p_video where id=result;
 return result;
end;$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('sf-post-video','sf-post-video',true,20971520,array['video/mp4'])
on conflict(id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists sf_post_video_creator_insert on storage.objects;
create policy sf_post_video_creator_insert on storage.objects for insert to authenticated with check(bucket_id='sf-post-video' and public.sf_is_creator() and name ~ '^[0-9a-f-]{36}\.mp4$');
create or replace function public.sf_evo_friend(p_uid uuid,p_other uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_uid<>p_other and not public.sf_restricted(p_uid,'account') and not public.sf_restricted(p_other,'account') and exists(select 1 from public.sf_friends f where f.accepted and least(f.requester,f.recipient)=least(p_uid,p_other) and greatest(f.requester,f.recipient)=greatest(p_uid,p_other))
 and (select count(*) from public.sf_social_preferences where user_id in(p_uid,p_other) and discoverable)=2
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=p_uid and b.target=p_other) or (b.blocker=p_other and b.target=p_uid));
$$;
-- Read receipts belong to the existing messages, not a second chat system.
alter table public.sf_evo_messages add column if not exists read_at timestamptz;
create or replace function public.sf_evo_chat_v2(p_other uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 update public.sf_evo_messages set read_at=now() where sender=p_other and recipient=uid and read_at is null and not hidden;
 return (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at,m.id),'[]'::jsonb) from
 (select id,sender,body,created_at,read_at from public.sf_evo_messages where least(sender,recipient)=least(uid,p_other) and greatest(sender,recipient)=greatest(uid,p_other) and not hidden order by created_at desc,id desc limit 100) m);
end;$$;
create or replace function public.sf_evo_inbox() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (
 select p.id,p.display_name as name,m.body,m.created_at,
 (select count(*) from public.sf_evo_messages n where n.sender=p.id and n.recipient=uid and n.read_at is null and not n.hidden) as unread
 from public.sf_profiles p cross join lateral (select body,created_at from public.sf_evo_messages where least(sender,recipient)=least(uid,p.id) and greatest(sender,recipient)=greatest(uid,p.id) and not hidden order by created_at desc,id desc limit 1) m
 where public.sf_evo_friend(uid,p.id) order by m.created_at desc limit 100) r);
end;$$;
alter table public.sf_social_preferences add column if not exists share_progress boolean not null default false;
create or replace function public.sf_social_progress_get() returns boolean language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin return coalesce((select share_progress from public.sf_social_preferences where user_id=uid),false);end;$$;
create or replace function public.sf_social_progress_set(p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 update public.sf_social_preferences set share_progress=coalesce(p_enabled,false) where user_id=uid and discoverable;
 if not found then raise exception 'Profile not discoverable' using errcode='42501';end if;
end;$$;
create or replace function public.sf_friend_profile(p_other uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 return (select jsonb_build_object('name',p.display_name,'xp',case when pref.share_progress then (select coalesce(sum(xp),0) from public.sf_xp_ledger where user_id=p.id) end,'title',case when pref.share_progress then coalesce((select title from public.sf_evo_titles where user_id=p.id and title=any(public.sf_evo_available_titles(p.id))),'') else '' end,'clan',case when pref.share_progress then coalesce((select g.name from public.sf_evo_clan_members m join public.sf_evo_clans g on g.id=m.clan_id and g.active where m.user_id=p.id),'') else '' end) from public.sf_profiles p join public.sf_social_preferences pref on pref.user_id=p.id where p.id=p_other);
end;$$;
create table if not exists public.sf_clan_messages(
 id uuid primary key default gen_random_uuid(),clan_id uuid not null references public.sf_evo_clans(id) on delete cascade,
 sender uuid not null references auth.users(id) on delete cascade,body text not null check(char_length(body) between 1 and 1000),created_at timestamptz not null default now()
);
alter table public.sf_clan_messages add column if not exists hidden boolean not null default false;
create index if not exists sf_clan_messages_recent on public.sf_clan_messages(clan_id,created_at desc);
create index if not exists sf_clan_messages_sender on public.sf_clan_messages(sender,created_at desc);
alter table public.sf_clan_messages enable row level security;
revoke all on public.sf_clan_messages from public,anon,authenticated;
grant all on public.sf_clan_messages to service_role;
create or replace function public.sf_clan_chat(p_clan uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_evo_clan_members m join public.sf_evo_clans g on g.id=m.clan_id and g.active where m.user_id=uid and m.clan_id=p_clan) then raise exception 'Clan unavailable' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at,r.id),'[]'::jsonb) from (select m.id,m.sender,p.display_name as name,m.body,m.created_at from public.sf_clan_messages m join public.sf_profiles p on p.id=m.sender join public.sf_social_preferences pref on pref.user_id=m.sender and pref.discoverable where m.clan_id=p_clan and not m.hidden and not exists(select 1 from public.sf_social_blocks b where (b.blocker=uid and b.target=m.sender) or (b.blocker=m.sender and b.target=uid)) order by m.created_at desc,m.id desc limit 100) r);
end;$$;
create or replace function public.sf_clan_send(p_clan uuid,p_id uuid,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(74005107);
 if public.sf_restricted(uid,'communication') or not exists(select 1 from public.sf_evo_clan_members m join public.sf_evo_clans g on g.id=m.clan_id and g.active where m.user_id=uid and m.clan_id=p_clan) then raise exception 'Clan unavailable' using errcode='42501';end if;
 if p_id is null or p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'Invalid message';end if;
 if exists(select 1 from public.sf_clan_messages where id=p_id and sender=uid and clan_id=p_clan) then return;end if;
 if exists(select 1 from public.sf_clan_messages where sender=uid and created_at>now()-interval '3 seconds') or (select count(*) from public.sf_clan_messages where sender=uid and created_at>now()-interval '1 day')>=100 then raise exception 'Message cooldown' using errcode='PT429';end if;
 insert into public.sf_clan_messages(id,clan_id,sender,body) values(p_id,p_clan,uid,btrim(p_body));
end;$$;
create table if not exists public.sf_clan_reports(
 message_id uuid primary key references public.sf_clan_messages(id) on delete cascade,
 reporter uuid not null references auth.users(id) on delete cascade,resolved boolean not null default false,created_at timestamptz not null default now()
);
alter table public.sf_clan_reports enable row level security;
revoke all on public.sf_clan_reports from public,anon,authenticated;
grant all on public.sf_clan_reports to service_role;
create or replace function public.sf_clan_report(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_clan_messages m join public.sf_evo_clan_members cm on cm.clan_id=m.clan_id and cm.user_id=uid join public.sf_evo_clans g on g.id=m.clan_id and g.active where m.id=p_id and m.sender<>uid and not m.hidden and not exists(select 1 from public.sf_social_blocks b where (b.blocker=uid and b.target=m.sender) or (b.blocker=m.sender and b.target=uid))) then raise exception 'Message unavailable' using errcode='42501';end if;
 insert into public.sf_clan_reports(message_id,reporter) values(p_id,uid) on conflict do nothing;
end;$$;
create or replace function public.sf_clan_reports_admin() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (select m.id,m.body,p.display_name as sender,g.name as clan,r.created_at from public.sf_clan_reports r join public.sf_clan_messages m on m.id=r.message_id join public.sf_evo_clans g on g.id=m.clan_id join public.sf_profiles p on p.id=m.sender where not r.resolved order by r.created_at desc limit 100) r);
end;$$;
create or replace function public.sf_clan_moderate(p_id uuid,p_hide boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 update public.sf_clan_reports set resolved=true where message_id=p_id and not resolved;
 if not found then raise exception 'Report unavailable';end if;
 if coalesce(p_hide,false) then update public.sf_clan_messages set hidden=true where id=p_id;end if;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),case when p_hide then 'clan_message:HIDE' else 'clan_report:DISMISS' end,p_id::text);
end;$$;
-- Generic notifications: never include private chat text on lock screens or email.
create or replace function public.sf_social_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare target_uid uuid; notice_title text;
begin
 if tg_table_name='sf_evo_messages' then target_uid:=new.recipient;notice_title:='Новое личное сообщение';
 else if new.parent_id is null then return new;end if;select user_id into target_uid from public.sf_comments where id=new.parent_id;notice_title:='Ответ на комментарий';end if;
 if target_uid is null or target_uid=auth.uid() or public.sf_restricted(target_uid,'account') then return new;end if;
 if exists(select 1 from public.sf_notification_preferences where user_id=target_uid and 'reminder'=any(muted_kinds)) then return new;end if;
 if not exists(select 1 from public.sf_notices where user_id=target_uid and kind='reminder' and title=notice_title and created_at>now()-interval '1 minute') then
 insert into public.sf_notices(user_id,kind,title,body) values(target_uid,'reminder',notice_title,'Откройте Swart Flame, чтобы посмотреть.');
 end if;
 return new;
end;$$;
drop trigger if exists sf_message_notice on public.sf_evo_messages;
create trigger sf_message_notice after insert on public.sf_evo_messages for each row execute function public.sf_social_notice();
drop trigger if exists sf_reply_notice on public.sf_comments;
create trigger sf_reply_notice after insert on public.sf_comments for each row when(new.state='approved') execute function public.sf_social_notice();
create or replace function public.sf_pro_analytics() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return jsonb_build_object('comments',(select count(*) from public.sf_comments where created_at>now()-interval '7 days'),'messages',(select count(*) from public.sf_evo_messages where created_at>now()-interval '7 days'),'clans',(select count(*) from public.sf_evo_clans where active),'restrictions',(select count(*) from public.sf_account_restrictions where until_at is null or until_at>now()));
end;$$;
revoke all on function public.sf_restricted(uuid,text),public.sf_guard_communication(),public.sf_social_notice(),public.sf_require_verified(),public.sf_require_creator() from public,anon,authenticated;
revoke all on function public.sf_is_creator(),public.sf_my_restriction(),public.sf_restriction_admin(uuid),public.sf_restriction_set(uuid,text,int,text),public.sf_comment_edit(uuid,text),public.sf_studio_save_post_v3(uuid,text,text,text,text,timestamptz,boolean,timestamptz,boolean,text[],text),public.sf_evo_chat_v2(uuid),public.sf_evo_inbox(),public.sf_friend_profile(uuid),public.sf_clan_chat(uuid),public.sf_clan_send(uuid,uuid,text),public.sf_pro_analytics() from public,anon,authenticated;
grant execute on function public.sf_is_creator(),public.sf_my_restriction(),public.sf_restriction_admin(uuid),public.sf_restriction_set(uuid,text,int,text),public.sf_comment_edit(uuid,text),public.sf_studio_save_post_v3(uuid,text,text,text,text,timestamptz,boolean,timestamptz,boolean,text[],text),public.sf_evo_chat_v2(uuid),public.sf_evo_inbox(),public.sf_friend_profile(uuid),public.sf_clan_chat(uuid),public.sf_clan_send(uuid,uuid,text),public.sf_pro_analytics() to authenticated;
revoke all on function public.sf_comments_thread(uuid) from public,anon,authenticated;
grant execute on function public.sf_comments_thread(uuid) to anon,authenticated;
revoke all on function public.sf_social_progress_get(),public.sf_social_progress_set(boolean) from public,anon,authenticated;
grant execute on function public.sf_social_progress_get(),public.sf_social_progress_set(boolean) to authenticated;
revoke all on function public.sf_clan_report(uuid),public.sf_clan_reports_admin(),public.sf_clan_moderate(uuid,boolean) from public,anon,authenticated;
grant execute on function public.sf_clan_report(uuid),public.sf_clan_reports_admin(),public.sf_clan_moderate(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
