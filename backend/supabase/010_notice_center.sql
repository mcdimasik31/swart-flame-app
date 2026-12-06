-- Run after 001–009. Dismissed notices are hidden only for their owner.
begin;
alter table public.sf_notices add column if not exists dismissed_at timestamptz;
drop policy if exists sf_notice_own on public.sf_notices;
create policy sf_notice_own on public.sf_notices for select to authenticated using(user_id=(select auth.uid()) and dismissed_at is null);
create index if not exists sf_notice_unread on public.sf_notices(user_id) where read_at is null and dismissed_at is null;
create or replace function public.sf_notice_unread_count() returns bigint
language sql stable security definer set search_path='' as $$
 select count(*) from public.sf_notices where user_id=auth.uid() and dismissed_at is null and read_at is null;
$$;
create or replace function public.sf_notice_mark_all() returns void
language sql security definer set search_path='' as $$
 update public.sf_notices set read_at=coalesce(read_at,now()),acknowledged_at=coalesce(acknowledged_at,now()) where user_id=auth.uid() and dismissed_at is null and read_at is null;
$$;
create or replace function public.sf_notice_dismiss_all() returns void
language sql security definer set search_path='' as $$
 update public.sf_notices set dismissed_at=now(),read_at=coalesce(read_at,now()),acknowledged_at=coalesce(acknowledged_at,now()) where user_id=auth.uid() and dismissed_at is null;
$$;
revoke all on function public.sf_notice_unread_count(),public.sf_notice_mark_all(),public.sf_notice_dismiss_all() from public,anon,authenticated;
grant execute on function public.sf_notice_unread_count(),public.sf_notice_mark_all(),public.sf_notice_dismiss_all() to authenticated;
commit;
