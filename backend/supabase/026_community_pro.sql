-- Apply after 025. Retire unused community modules without deleting their historical data.
begin;
revoke all on function public.sf_evo_clans_list(),public.sf_evo_clan_action(text,uuid,text,text),public.sf_clan_chat(uuid),public.sf_clan_send(uuid,uuid,text),public.sf_clan_report(uuid),public.sf_clan_reports_admin(),public.sf_clan_moderate(uuid,boolean) from public,anon,authenticated;
create or replace function public.sf_friend_profile(p_other uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 return (select jsonb_build_object('name',p.display_name,'xp',case when pref.share_progress then (select coalesce(sum(xp),0) from public.sf_xp_ledger where user_id=p.id) end,'title',case when pref.share_progress then coalesce((select title from public.sf_evo_titles where user_id=p.id and title=any(public.sf_evo_available_titles(p.id))),'') else '' end) from public.sf_profiles p join public.sf_social_preferences pref on pref.user_id=p.id where p.id=p_other);
end;$$;

create or replace function public.sf_pro_analytics() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return jsonb_build_object('comments',(select count(*) from public.sf_comments where created_at>now()-interval '7 days'),'messages',(select count(*) from public.sf_evo_messages where created_at>now()-interval '7 days'),'restrictions',(select count(*) from public.sf_account_restrictions where until_at is null or until_at>now()));
end;$$;
alter table public.sf_evo_messages add column if not exists reply_id uuid references public.sf_evo_messages(id) on delete set null;
create table if not exists public.sf_chat_reactions(
 message_id uuid references public.sf_evo_messages(id) on delete cascade,user_id uuid references auth.users(id) on delete cascade,
 reaction text not null check(reaction in ('heart','like','fire','laugh','sad')),primary key(message_id,user_id)
);
alter table public.sf_chat_reactions enable row level security;
revoke all on public.sf_chat_reactions from public,anon,authenticated;
grant all on public.sf_chat_reactions to service_role;
create or replace function public.sf_chat_send_v4(p_other uuid,p_id uuid,p_body text,p_reply uuid,p_media boolean) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(74005107);
 if public.sf_restricted(uid,'communication') or not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 if exists(select 1 from public.sf_evo_messages where id=p_id and sender=uid and recipient=p_other) then return;end if;
 if p_reply is not null and not exists(select 1 from public.sf_evo_messages m where m.id=p_reply and not m.hidden and ((m.sender=uid and m.recipient=p_other) or (m.sender=p_other and m.recipient=uid))) then raise exception 'Reply unavailable' using errcode='42501';end if;
 if p_media then perform public.sf_chat_send_media(p_other,p_id,p_body);else perform public.sf_evo_send(p_other,p_id,p_body);end if;
 update public.sf_evo_messages set reply_id=p_reply where id=p_id and sender=uid and recipient=p_other;
end;$$;
create or replace function public.sf_chat_reaction(p_id uuid,p_reaction text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); peer uuid;
begin
 perform pg_advisory_xact_lock(74005107);
 if public.sf_restricted(uid,'communication') then raise exception 'Communication restricted' using errcode='42501';end if;
 select case when sender=uid then recipient else sender end into peer from public.sf_evo_messages where id=p_id and not hidden and uid in(sender,recipient);
 if not found or not coalesce(public.sf_evo_friend(uid,peer),false) then raise exception 'Message unavailable' using errcode='42501';end if;
 if p_reaction is null then delete from public.sf_chat_reactions where message_id=p_id and user_id=uid;
 else
 if p_reaction not in ('heart','like','fire','laugh','sad') then raise exception 'Invalid reaction';end if;
 insert into public.sf_chat_reactions values(p_id,uid,p_reaction) on conflict(message_id,user_id) do update set reaction=excluded.reaction;
 end if;
 perform public.sf_signal_user(peer);
end;$$;
create or replace function public.sf_chat_v4(p_other uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 update public.sf_evo_messages set read_at=now() where sender=p_other and recipient=uid and read_at is null and not hidden;
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at,r.id),'[]'::jsonb) from (
 select m.id,m.sender,m.body,m.created_at,m.read_at,m.edited_at,a.kind as media_kind,a.path as media_path,m.reply_id,
 left(q.body,160) as reply_body, own.reaction as my_reaction,other.reaction as other_reaction
 from public.sf_evo_messages m left join public.sf_chat_media a on a.id=m.id and a.sender=m.sender and a.recipient=m.recipient
 left join public.sf_evo_messages q on q.id=m.reply_id and not q.hidden and ((q.sender=uid and q.recipient=p_other) or (q.sender=p_other and q.recipient=uid))
 left join public.sf_chat_reactions own on own.message_id=m.id and own.user_id=uid
 left join public.sf_chat_reactions other on other.message_id=m.id and other.user_id=p_other
 where least(m.sender,m.recipient)=least(uid,p_other) and greatest(m.sender,m.recipient)=greatest(uid,p_other) and not m.hidden order by m.created_at desc,m.id desc limit 100) r);
end;$$;
-- Opt-in, short-lived presence. Only current friends can see it; no last-seen history.
alter table public.sf_social_preferences add column if not exists share_presence boolean not null default false;
create table if not exists public.sf_chat_presence_state(
 user_id uuid primary key references auth.users(id) on delete cascade,peer uuid references auth.users(id) on delete cascade,
 active_until timestamptz not null,typing_until timestamptz
);
alter table public.sf_chat_presence_state enable row level security;
revoke all on public.sf_chat_presence_state from public,anon,authenticated;
grant all on public.sf_chat_presence_state to service_role;
create or replace function public.sf_presence_get() returns boolean language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin return coalesce((select share_presence from public.sf_social_preferences where user_id=uid and discoverable),false);end;$$;
create or replace function public.sf_presence_set(p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 update public.sf_social_preferences set share_presence=coalesce(p_enabled,false) where user_id=uid and discoverable;
 if not found then raise exception 'Profile not discoverable' using errcode='42501';end if;
 if not coalesce(p_enabled,false) then delete from public.sf_chat_presence_state where user_id=uid;end if;
end;$$;
create or replace function public.sf_chat_heartbeat(p_other uuid,p_typing boolean) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) or not public.sf_presence_get() then return;end if;
 insert into public.sf_chat_presence_state values(uid,p_other,now()+interval '25 seconds',case when p_typing and not public.sf_restricted(uid,'communication') then now()+interval '8 seconds' end)
 on conflict(user_id) do update set peer=excluded.peer,active_until=excluded.active_until,typing_until=excluded.typing_until;
end;$$;
create or replace function public.sf_chat_presence(p_other uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 return coalesce((select jsonb_build_object('online',s.active_until>now(),'typing',coalesce(s.peer=uid and s.typing_until>now(),false)) from public.sf_chat_presence_state s join public.sf_social_preferences p on p.user_id=s.user_id and p.discoverable and p.share_presence where s.user_id=p_other),'{"online":false,"typing":false}'::jsonb);
end;$$;
revoke all on function public.sf_chat_send_v4(uuid,uuid,text,uuid,boolean),public.sf_chat_reaction(uuid,text),public.sf_chat_v4(uuid),public.sf_presence_get(),public.sf_presence_set(boolean),public.sf_chat_heartbeat(uuid,boolean),public.sf_chat_presence(uuid) from public,anon,authenticated;
grant execute on function public.sf_chat_send_v4(uuid,uuid,text,uuid,boolean),public.sf_chat_reaction(uuid,text),public.sf_chat_v4(uuid),public.sf_presence_get(),public.sf_presence_set(boolean),public.sf_chat_heartbeat(uuid,boolean),public.sf_chat_presence(uuid) to authenticated;
-- Opt-in Auth Hook: rejects issuance and refresh of tokens for actively restricted accounts.
-- Configure in Authentication > Hooks only after testing; do not overwrite another hook.
create or replace function public.sf_auth_access_hook(event jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if event->>'user_id' is null or jsonb_typeof(event->'claims') is distinct from 'object' then
 return jsonb_build_object('error',jsonb_build_object('http_code',400,'message','Invalid auth event'));end if;
 if public.sf_restricted((event->>'user_id')::uuid,'account') then
 return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Account restricted'));end if;
 return event;
end;$$;
revoke all on function public.sf_auth_access_hook(jsonb) from public,anon,authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.sf_auth_access_hook(jsonb),public.sf_restricted(uuid,text) to supabase_auth_admin;
-- Never clean up sent or reported media. Reserve the unused object before deleting via Storage API.
alter table public.sf_chat_media add column if not exists cleanup_pending boolean not null default false;
create or replace function public.sf_chat_media_expiry_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.sf_chat_media a where a.id=new.id and (a.sender<>new.sender or a.recipient<>new.recipient or a.cleanup_pending or a.created_at<now()-interval '1 day')) then
 raise exception 'Attachment reservation expired' using errcode='42501';end if;
 return new;
end;$$;
drop trigger if exists sf_chat_media_expiry_guard on public.sf_evo_messages;
create trigger sf_chat_media_expiry_guard before insert on public.sf_evo_messages for each row execute function public.sf_chat_media_expiry_guard();
create or replace function public.sf_chat_cleanup_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform pg_advisory_xact_lock(74005107);
 with candidates as (select id from public.sf_chat_media a where a.created_at<now()-interval '1 day' and not exists(select 1 from public.sf_evo_messages m where m.id=a.id) order by a.created_at limit 50),
 claimed as (update public.sf_chat_media a set cleanup_pending=true from candidates c where a.id=c.id returning a.id,a.path)
 select coalesce(jsonb_agg(to_jsonb(claimed)),'[]'::jsonb) into result from claimed;
 return result;
end;$$;
create or replace function public.sf_chat_cleanup_finish(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(74005107);
 delete from public.sf_chat_media a where a.id=p_id and a.cleanup_pending and not exists(select 1 from public.sf_evo_messages m where m.id=a.id) and not exists(select 1 from storage.objects o where o.bucket_id='sf-chat-private' and o.name=a.path);
 return found;
end;$$;
revoke all on function public.sf_chat_media_expiry_guard(),public.sf_chat_cleanup_claim(),public.sf_chat_cleanup_finish(uuid) from public,anon,authenticated;
grant execute on function public.sf_chat_cleanup_claim(),public.sf_chat_cleanup_finish(uuid) to service_role;
notify pgrst,'reload schema';
commit;
