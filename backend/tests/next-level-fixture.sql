-- Disposable CI schema only. No production data.
alter table storage.objects add column metadata jsonb default '{}';
alter table public.sf_notices add column push_state text default 'queued',add column acknowledged_at timestamptz,add column dismissed_at timestamptz,add column push_ticket text,add column push_token text,add column push_at timestamptz,add column campaign_id uuid;
create table public.sf_devices(token text primary key,user_id uuid,updated_at timestamptz default now(),sound_version int default 2);
create table public.sf_notice_campaigns(id uuid primary key,post_id uuid);
insert into public.sf_devices values('ExponentPushToken[test]','00000000-0000-0000-0000-000000000003',now(),2);
update public.sf_evo_messages set created_at=now()-interval '2 days';
update public.sf_social_preferences set discoverable=true;
delete from public.sf_social_blocks;
delete from public.sf_account_restrictions;
grant usage on schema storage to authenticated;
grant select,insert on storage.objects to authenticated;
create publication supabase_realtime;
