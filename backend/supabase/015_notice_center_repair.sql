-- Safe to apply after 002, including when 010 was missed. Does not delete records.
begin;
alter table public.sf_notices add column if not exists dismissed_at timestamptz;
alter table public.sf_notices enable row level security;
drop policy if exists sf_notice_own on public.sf_notices;
create policy sf_notice_own on public.sf_notices for select to authenticated
 using (user_id=(select auth.uid()) and dismissed_at is null);
create index if not exists sf_notice_unread on public.sf_notices(user_id) where read_at is null and dismissed_at is null;

create or replace function public.sf_notice_unread_count() returns bigint
language sql stable security definer set search_path='' as $$
 select count(*) from public.sf_notices n where n.user_id=auth.uid() and n.dismissed_at is null and n.read_at is null;
$$;
-- Return the authoritative unread count after the mutation, in one transaction.
create or replace function public.sf_notice_change_all(p_clear boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); affected bigint; unread_count bigint;
begin
 if uid is null then raise exception 'Login required' using errcode='42501';end if;
 if p_clear is null then raise exception 'Invalid operation' using errcode='22023';end if;
 if p_clear then
  update public.sf_notices n set dismissed_at=now(),read_at=coalesce(n.read_at,now()),acknowledged_at=coalesce(n.acknowledged_at,now())
   where n.user_id=uid and n.dismissed_at is null;
 else
  update public.sf_notices n set read_at=coalesce(n.read_at,now()),acknowledged_at=coalesce(n.acknowledged_at,now())
   where n.user_id=uid and n.dismissed_at is null and n.read_at is null;
 end if;
 get diagnostics affected=row_count;
 select count(*) into unread_count from public.sf_notices n where n.user_id=uid and n.dismissed_at is null and n.read_at is null;
 return jsonb_build_object('affected',affected,'unread',unread_count);
end;$$;
-- Preserve RPC names and return types used by already installed APKs.
create or replace function public.sf_notice_mark_all() returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_notice_change_all(false);end;$$;
create or replace function public.sf_notice_dismiss_all() returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_notice_change_all(true);end;$$;
-- Explicitly restrict the list to the caller; never return delivery metadata.
create or replace function public.sf_notice_list() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id),'[]'::jsonb)
 from (select id,kind,title,body,created_at,read_at from public.sf_notices
 where user_id=auth.uid() and dismissed_at is null order by created_at desc,id limit 100) n;
$$;
revoke all on function public.sf_notice_change_all(boolean),public.sf_notice_mark_all(),public.sf_notice_dismiss_all(),public.sf_notice_unread_count(),public.sf_notice_list() from public,anon,authenticated;
grant execute on function public.sf_notice_change_all(boolean),public.sf_notice_mark_all(),public.sf_notice_dismiss_all(),public.sf_notice_unread_count(),public.sf_notice_list() to authenticated;
notify pgrst,'reload schema';
commit;
