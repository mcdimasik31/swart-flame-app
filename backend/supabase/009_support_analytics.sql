-- Apply after 001–008.
begin;
create table if not exists public.sf_support_tickets(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 subject text not null check(char_length(subject) between 1 and 200),body text not null check(char_length(body) between 1 and 4000),
 reply text not null default '' check(char_length(reply)<=4000),
 state text not null default 'open' check(state in ('open','answered','closed')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.sf_support_tickets enable row level security;
revoke all on public.sf_support_tickets from public,anon,authenticated;
grant all on public.sf_support_tickets to service_role;
create or replace function public.sf_support_create(p_subject text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); result uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('support:'||uid::text,0));
 if (select count(*) from public.sf_support_tickets where user_id=uid and created_at>now()-interval '1 day')>=5 then raise exception 'Support rate limit' using errcode='PT429';end if;
 insert into public.sf_support_tickets(user_id,subject,body) values(uid,btrim(p_subject),btrim(p_body)) returning id into result;return result;
end;$$;
create or replace function public.sf_support_list(p_admin boolean default false) returns setof public.sf_support_tickets
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin if p_admin then perform public.sf_require_creator();end if;
 return query select * from public.sf_support_tickets t where p_admin or t.user_id=uid order by t.updated_at desc limit 100;
end;$$;
create or replace function public.sf_support_reply(p_id uuid,p_reply text,p_close boolean) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 if p_reply is null or char_length(btrim(p_reply)) not between 1 and 4000 then raise exception 'Reply required';end if;
 update public.sf_support_tickets set reply=btrim(p_reply),state=case when p_close then 'closed' else 'answered' end,updated_at=now() where id=p_id;
 if not found then raise exception 'Ticket not found';end if;
end;$$;
create or replace function public.sf_studio_analytics(p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin perform public.sf_require_creator();
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>365 then raise exception 'Invalid date range';end if;
 select jsonb_build_object(
 'users',(select count(*) from public.sf_profiles where (created_at at time zone 'Europe/Moscow')::date between p_from and p_to),
 'visits',(select count(*) from public.sf_daily_visits where visit_date between p_from and p_to),
 'unique_visitors',(select count(distinct user_id) from public.sf_daily_visits where visit_date between p_from and p_to),
 'orders',(select count(*) from public.sf_shop_orders where (created_at at time zone 'Europe/Moscow')::date between p_from and p_to),
 'open_tickets',(select count(*) from public.sf_support_tickets where state='open'),
 'daily',(select coalesce(jsonb_agg(jsonb_build_object('day',d.visit_day,'visits',d.n) order by d.visit_day),'[]'::jsonb) from (
 select g.calendar_day::date AS visit_day,(select count(*) from public.sf_daily_visits v where v.visit_date=g.calendar_day::date) AS n from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') AS g(calendar_day)) AS d),
 'top_posts',(select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc,x.likes desc),'[]'::jsonb) from (
 select p.title,count(e.user_id) filter(where e.viewed) views,count(e.user_id) filter(where e.liked) likes
 from public.sf_studio_posts p left join public.sf_post_engagement e on e.post_id=p.id
 where p.published_at<=now() group by p.id,p.title order by views desc,likes desc,p.id limit 10) x)
 ) into result;return result;
end;$$;
revoke all on function public.sf_support_create(text,text),public.sf_support_list(boolean),public.sf_support_reply(uuid,text,boolean),public.sf_studio_analytics(date,date) from public,anon,authenticated;
grant execute on function public.sf_support_create(text,text),public.sf_support_list(boolean),public.sf_support_reply(uuid,text,boolean),public.sf_studio_analytics(date,date) to authenticated;
commit;
