-- Isolated PostgreSQL contract fixture; never run against the production project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.sf_profiles(id uuid primary key references auth.users(id),display_name text not null,role text not null);
create table public.sf_xp_ledger(user_id uuid references auth.users(id),event_key text not null,kind text not null,xp int not null,sparks int not null,created_at timestamptz default now(),primary key(user_id,event_key));
create table public.sf_reward_claims(user_id uuid references auth.users(id),reward_id text,cost int not null,primary key(user_id,reward_id));
create table public.sf_studio_audit(actor uuid,action text,target text);
create table public.sf_social_preferences(user_id uuid primary key references auth.users(id),discoverable boolean not null default false);
create table public.sf_social_blocks(blocker uuid,target uuid,primary key(blocker,target));
create table public.sf_friends(requester uuid,recipient uuid,accepted boolean default false,primary key(requester,recipient));
create function public.sf_require_verified() returns uuid language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Verified account required' using errcode='42501';end if;return uid;end;$$;
create function public.sf_require_creator() returns void language plpgsql stable security definer set search_path='' as $$
begin if not exists(select 1 from public.sf_profiles where id=public.sf_require_verified() and role='creator') then raise exception 'Creator required' using errcode='42501';end if;end;$$;
create function public.sf_is_studio_owner() returns boolean language sql stable security definer set search_path='' as $$select auth.uid()='00000000-0000-0000-0000-000000000001'::uuid$$;
create function public.sf_sync_progress(p_uid uuid) returns void language plpgsql security definer set search_path='' as $$begin perform pg_advisory_xact_lock(hashtextextended('sf-progress:'||p_uid::text,0));end;$$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001',now()),('00000000-0000-0000-0000-000000000002',now()),('00000000-0000-0000-0000-000000000003',now()),('00000000-0000-0000-0000-000000000004',now());
insert into public.sf_profiles values ('00000000-0000-0000-0000-000000000001','Owner','creator'),('00000000-0000-0000-0000-000000000002','Citizen 1','citizen'),('00000000-0000-0000-0000-000000000003','Citizen 2','citizen'),('00000000-0000-0000-0000-000000000004','Admin','creator');
insert into public.sf_social_preferences select id,true from public.sf_profiles;
insert into public.sf_friends values ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003',true);
