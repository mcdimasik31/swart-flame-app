-- Run after 001_initial.sql. Use only a verified first-party project.
begin;
create table if not exists public.sf_devices(
 token text primary key check(token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 updated_at timestamptz not null default now()
);
create index if not exists sf_devices_user on public.sf_devices(user_id,updated_at desc);
create table if not exists public.sf_notification_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 email_fallback boolean not null default false
);
create table if not exists public.sf_notices(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('news','promotion','giveaway','tournament','book','reminder','account')),
 title text not null check(char_length(title) between 1 and 200),
 body text not null check(char_length(body) between 1 and 4000),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 acknowledged_at timestamptz,
 push_state text not null default 'queued' check(push_state in ('queued','sent','failed')),
 push_ticket text,
 push_token text,
 push_at timestamptz,
 email_sent_at timestamptz,
 email_attempt_at timestamptz
);
alter table public.sf_devices enable row level security;
alter table public.sf_notification_preferences enable row level security;
alter table public.sf_notices enable row level security;
revoke all on public.sf_devices,public.sf_notification_preferences,public.sf_notices from public,anon,authenticated;
grant all on public.sf_devices,public.sf_notification_preferences,public.sf_notices to service_role;
grant select(id,kind,title,body,created_at,read_at) on public.sf_notices to authenticated;
drop policy if exists sf_notice_own on public.sf_notices;
create policy sf_notice_own on public.sf_notices for select to authenticated using(user_id=(select auth.uid()));
create index if not exists sf_notice_user on public.sf_notices(user_id,created_at desc);
create or replace function public.sf_register_device(p_token text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Login required';end if;
 insert into public.sf_devices(token,user_id) values(p_token,auth.uid())
 on conflict(token) do update set user_id=excluded.user_id,updated_at=now();
end;$$;
create or replace function public.sf_remove_device(p_token text) returns void language sql security definer set search_path='' as $$
 delete from public.sf_devices where token=p_token and user_id=auth.uid();
$$;
create or replace function public.sf_ack_notice(p_id uuid) returns void language sql security definer set search_path='' as $$
 update public.sf_notices set acknowledged_at=coalesce(acknowledged_at,now()) where id=p_id and user_id=auth.uid();
$$;
create or replace function public.sf_read_notice(p_id uuid) returns void language sql security definer set search_path='' as $$
 update public.sf_notices set read_at=coalesce(read_at,now()),acknowledged_at=coalesce(acknowledged_at,now()) where id=p_id and user_id=auth.uid();
$$;
create or replace function public.sf_email_preference() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select email_fallback from public.sf_notification_preferences where user_id=auth.uid()),false);
$$;
create or replace function public.sf_set_email_preference(p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Login required';end if;
 insert into public.sf_notification_preferences(user_id,email_fallback) values(auth.uid(),p_enabled)
 on conflict(user_id) do update set email_fallback=excluded.email_fallback;
end;$$;
revoke all on function public.sf_register_device(text),public.sf_remove_device(text),public.sf_ack_notice(uuid),public.sf_read_notice(uuid),public.sf_email_preference(),public.sf_set_email_preference(boolean) from public,anon,authenticated;
grant execute on function public.sf_register_device(text),public.sf_remove_device(text),public.sf_ack_notice(uuid),public.sf_read_notice(uuid),public.sf_email_preference(),public.sf_set_email_preference(boolean) to authenticated;
-- Only the service role can obtain delivery addresses. Avoid exposing email via the mobile API.
create or replace function public.sf_delivery_batch(p_limit int default 100)
 returns table(id uuid,kind text,title text,body text,created_at timestamptz,acknowledged_at timestamptz,push_state text,push_ticket text,push_at timestamptz,push_token text,device_token text,email text,email_attempt_at timestamptz)
 language sql stable security definer set search_path='' as $$
 select n.id,n.kind,n.title,n.body,n.created_at,n.acknowledged_at,n.push_state,n.push_ticket,n.push_at,n.push_token,
 (select d.token from public.sf_devices d where d.user_id=n.user_id order by d.updated_at desc limit 1),
 case when n.email_sent_at is null and pref.email_fallback and u.email_confirmed_at is not null then u.email else null end,n.email_attempt_at
 from public.sf_notices n join auth.users u on u.id=n.user_id left join public.sf_notification_preferences pref on pref.user_id=n.user_id
 where n.created_at>now()-interval '7 days' and n.acknowledged_at is null and (
 n.push_state='queued' or (n.push_state='sent' and n.push_ticket is not null and n.push_at<now()-interval '15 minutes')
 or (n.email_sent_at is null and pref.email_fallback and u.email_confirmed_at is not null and
 (n.email_attempt_at is null or n.email_attempt_at<now()-interval '15 minutes') and
 (n.push_state='failed' or n.created_at<now()-interval '30 minutes')))
 order by n.created_at limit greatest(1,least(p_limit,100));
$$;
revoke all on function public.sf_delivery_batch(int) from public,anon,authenticated;
grant execute on function public.sf_delivery_batch(int) to service_role;
commit;
