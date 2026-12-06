-- Run after 010 (or 015 repair). Ensure the dismissal schema exists before creating snapshot RPC.
begin;
alter table public.sf_notices add column if not exists dismissed_at timestamptz;
drop policy if exists sf_notice_own on public.sf_notices;
create policy sf_notice_own on public.sf_notices for select to authenticated using(user_id=(select auth.uid()) and dismissed_at is null);
create index if not exists sf_notice_unread on public.sf_notices(user_id) where read_at is null and dismissed_at is null;
alter table public.sf_devices add column if not exists sound_version int not null default 1 check(sound_version in (1,2));
create or replace function public.sf_register_device_v2(p_token text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Login required';end if;
 insert into public.sf_devices(token,user_id,sound_version) values(p_token,auth.uid(),2)
 on conflict(token) do update set user_id=excluded.user_id,updated_at=now(),sound_version=2;
end;$$;
-- Old app may be installed again on a device with the same token.
create or replace function public.sf_register_device(p_token text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Login required';end if;
 insert into public.sf_devices(token,user_id,sound_version) values(p_token,auth.uid(),1)
 on conflict(token) do update set user_id=excluded.user_id,updated_at=now(),sound_version=1;
end;$$;
create or replace function public.sf_notice_snapshot() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('count',(select count(*) from public.sf_notices where user_id=auth.uid() and dismissed_at is null and read_at is null),
 'recent',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id) from (select id,kind,created_at from public.sf_notices where user_id=auth.uid() and dismissed_at is null and read_at is null order by created_at desc,id limit 100) n),'[]'::jsonb));
$$;
create or replace function public.sf_delivery_batch_v2(p_limit int default 100) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(n)||jsonb_build_object('sound_version',coalesce(d.sound_version,1)) order by n.created_at),'[]'::jsonb)
 from public.sf_delivery_batch(p_limit) n left join public.sf_devices d on d.token=n.device_token;
$$;
revoke all on function public.sf_register_device_v2(text),public.sf_notice_snapshot(),public.sf_delivery_batch_v2(int) from public,anon,authenticated;
grant execute on function public.sf_register_device_v2(text),public.sf_notice_snapshot() to authenticated;
grant execute on function public.sf_delivery_batch_v2(int) to service_role;
notify pgrst,'reload schema';
commit;
