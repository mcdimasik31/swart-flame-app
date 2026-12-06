begin;
create table if not exists public.sf_social_preferences(user_id uuid primary key references auth.users(id) on delete cascade,discoverable boolean not null default false);
create table if not exists public.sf_follows(follower uuid not null references auth.users(id) on delete cascade,target uuid not null references auth.users(id) on delete cascade,primary key(follower,target),check(follower<>target));
create table if not exists public.sf_friends(requester uuid not null references auth.users(id) on delete cascade,recipient uuid not null references auth.users(id) on delete cascade,accepted boolean not null default false,primary key(requester,recipient),check(requester<>recipient));
create unique index if not exists sf_friend_pair on public.sf_friends(least(requester,recipient),greatest(requester,recipient));
create table if not exists public.sf_social_blocks(blocker uuid not null references auth.users(id) on delete cascade,target uuid not null references auth.users(id) on delete cascade,primary key(blocker,target),check(blocker<>target));
alter table public.sf_social_preferences enable row level security;
alter table public.sf_follows enable row level security;
alter table public.sf_friends enable row level security;
alter table public.sf_social_blocks enable row level security;
revoke all on public.sf_social_preferences,public.sf_follows,public.sf_friends,public.sf_social_blocks from public,anon,authenticated;
grant all on public.sf_social_preferences,public.sf_follows,public.sf_friends,public.sf_social_blocks to service_role;
create or replace function public.sf_social_visibility(p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(74005107);
 insert into public.sf_social_preferences(user_id,discoverable) values(uid,coalesce(p_enabled,false)) on conflict(user_id) do update set discoverable=excluded.discoverable;
 if not coalesce(p_enabled,false) then
 delete from public.sf_follows where follower=uid or target=uid;
 delete from public.sf_friends where requester=uid or recipient=uid;
 end if;
end;$$;
create or replace function public.sf_social_list(p_query text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); visible boolean;
begin
 select coalesce((select discoverable from public.sf_social_preferences where user_id=uid),false) into visible;
 return jsonb_build_object('visible',visible,'blocked',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by p.display_name),'[]'::jsonb) from public.sf_social_blocks b join public.sf_profiles p on p.id=b.target where b.blocker=uid),
 'people',case when not visible then '[]'::jsonb else (select coalesce(jsonb_agg(to_jsonb(r) order by r.priority desc,r.name,r.id),'[]'::jsonb) from (
 select p.id,p.display_name as name,
 exists(select 1 from public.sf_follows f where f.follower=uid and f.target=p.id) as following,
 exists(select 1 from public.sf_follows f where f.follower=p.id and f.target=uid) as follows_me,
 coalesce((select case when f.accepted then 'friend' when f.requester=uid then 'outgoing' else 'incoming' end from public.sf_friends f where (f.requester=uid and f.recipient=p.id) or (f.recipient=uid and f.requester=p.id)),'none') as friendship,
 exists(select 1 from public.sf_friends f where (f.requester=uid and f.recipient=p.id) or (f.recipient=uid and f.requester=p.id)) as priority
 from public.sf_profiles p join public.sf_social_preferences pref on pref.user_id=p.id and pref.discoverable
 where p.id<>uid and not exists(select 1 from public.sf_social_blocks b where (b.blocker=uid and b.target=p.id) or (b.blocker=p.id and b.target=uid))
 and (strpos(lower(p.display_name),lower(left(coalesce(p_query,''),60)))>0 or coalesce(p_query,'')='')
 order by priority desc,p.display_name,p.id limit 100) r) end);
end;$$;
create or replace function public.sf_social_action(p_target uuid,p_action text) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if p_target is null or p_target=uid or p_action is null then raise exception 'Invalid target' using errcode='22023';end if;
 perform pg_advisory_xact_lock(74005107);
 if p_action='unblock' then delete from public.sf_social_blocks where blocker=uid and target=p_target;return;end if;
 if p_action='block' then
 if not exists(select 1 from public.sf_social_preferences where user_id=p_target and discoverable) then raise exception 'Participant unavailable';end if;
 insert into public.sf_social_blocks values(uid,p_target) on conflict do nothing;
 delete from public.sf_follows where (follower=uid and target=p_target) or (follower=p_target and target=uid);
 delete from public.sf_friends where (requester=uid and recipient=p_target) or (requester=p_target and recipient=uid);return;
 end if;
 if not exists(select 1 from public.sf_social_preferences where user_id=uid and discoverable) or not exists(select 1 from public.sf_social_preferences where user_id=p_target and discoverable) or exists(select 1 from public.sf_social_blocks b where (b.blocker=uid and b.target=p_target) or (b.blocker=p_target and b.target=uid)) then raise exception 'Participant unavailable' using errcode='42501';end if;
 case p_action
 when 'follow' then insert into public.sf_follows values(uid,p_target) on conflict do nothing;
 when 'unfollow' then delete from public.sf_follows where follower=uid and target=p_target;
 when 'request' then insert into public.sf_friends(requester,recipient) values(uid,p_target) on conflict do nothing;
 when 'accept' then update public.sf_friends set accepted=true where requester=p_target and recipient=uid;
 when 'remove' then delete from public.sf_friends where (requester=uid and recipient=p_target) or (requester=p_target and recipient=uid);
 else raise exception 'Invalid action' using errcode='22023';
 end case;
end;$$;
revoke all on function public.sf_social_visibility(boolean),public.sf_social_list(text),public.sf_social_action(uuid,text) from public,anon,authenticated;
grant execute on function public.sf_social_visibility(boolean),public.sf_social_list(text),public.sf_social_action(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
