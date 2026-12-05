-- Run after 001 and 002. Banners are deliberately public; upload only public artwork.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('sf-banners','sf-banners',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create or replace function public.sf_list_banners()
returns table(name text,revision text) language sql stable security definer set search_path='' as $$
 select o.name,o.updated_at::text from storage.objects o
 where o.bucket_id='sf-banners' and o.name !~ '/' and o.name ~* '\.(jpg|jpeg|png|webp)$'
 order by o.name limit 50;
$$;
revoke all on function public.sf_list_banners() from public,anon,authenticated;
grant execute on function public.sf_list_banners() to anon,authenticated;
create table if not exists public.sf_daily_visits(
 user_id uuid not null references auth.users(id) on delete cascade,
 visit_date date not null,
 created_at timestamptz not null default now(),
 primary key(user_id,visit_date)
);
create table if not exists public.sf_monthly_rewards(
 month_start date primary key check(extract(day from month_start)=1),
 reward text not null check(char_length(reward) between 1 and 500)
);
alter table public.sf_daily_visits enable row level security;
alter table public.sf_monthly_rewards enable row level security;
revoke all on public.sf_daily_visits,public.sf_monthly_rewards from public,anon,authenticated;
grant all on public.sf_daily_visits,public.sf_monthly_rewards to service_role;
create or replace function public.sf_record_visit() returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 today date:=(now() at time zone 'Europe/Moscow')::date;
 first_day date:=date_trunc('month',today)::date;
 next_day date:=(first_day+interval '1 month')::date;
 prev_day date:=(first_day-interval '1 month')::date;
 count_days int:=next_day-first_day;
 visit_days jsonb;
 visit_count int;
 prev_count int;
 prize text;
 prev_prize text;
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then
 raise exception 'Verified account required' using errcode='42501';end if;
 insert into public.sf_daily_visits(user_id,visit_date) values(uid,today) on conflict do nothing;
 select coalesce(jsonb_agg(extract(day from v.visit_date)::int order by v.visit_date),'[]'::jsonb),count(*)::int
 into visit_days,visit_count from public.sf_daily_visits v where v.user_id=uid and v.visit_date>=first_day and v.visit_date<next_day;
 select count(*)::int into prev_count from public.sf_daily_visits v where v.user_id=uid and v.visit_date>=prev_day and v.visit_date<first_day;
 select r.reward into prize from public.sf_monthly_rewards r where r.month_start=first_day;
 select r.reward into prev_prize from public.sf_monthly_rewards r where r.month_start=prev_day;
 return jsonb_build_object('today',today,'month',first_day,'days',count_days,'visited',visit_days,'reward',prize,'eligible',visit_count=count_days,
 'previous',jsonb_build_object('month',prev_day,'reward',prev_prize,'eligible',prev_count=first_day-prev_day));
end;$$;
revoke all on function public.sf_record_visit() from public,anon,authenticated;
grant execute on function public.sf_record_visit() to authenticated;
commit;
