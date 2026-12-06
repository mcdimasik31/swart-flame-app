-- Apply after 011–013. All time periods use Moscow calendar dates.
begin;
create table if not exists public.sf_daily_post_opens(
 user_id uuid not null references auth.users(id) on delete cascade, open_date date not null,
 primary key(user_id,open_date)
);
create table if not exists public.sf_seasons(
 id uuid primary key default gen_random_uuid(),title text not null check(char_length(btrim(title)) between 1 and 100),
 description text not null default '' check(char_length(description)<=1000),starts_on date not null,ends_on date not null,
 check(ends_on>=starts_on and ends_on-starts_on<=180)
);
create table if not exists public.sf_profile_styles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 frame text not null default '' check(frame in ('','frame_ember','frame_guardian','frame_legend')),
 cover text not null default '' check(cover in ('','cover_flame','cover_night')),
 title text not null default '' check(title in ('','title_legend'))
);
alter table public.sf_daily_post_opens enable row level security;
alter table public.sf_seasons enable row level security;
alter table public.sf_profile_styles enable row level security;
revoke all on public.sf_daily_post_opens,public.sf_seasons,public.sf_profile_styles from public,anon,authenticated;
grant all on public.sf_daily_post_opens,public.sf_seasons,public.sf_profile_styles to service_role;
insert into public.sf_virtual_rewards(id,title,description,cost) values
 ('frame_ember','Огненная рамка','Редкая рамка аватара',250),
 ('frame_guardian','Щит атамана','Эпическая рамка аватара',500),
 ('frame_legend','Корона легенды','Легендарная рамка аватара',1500),
 ('cover_flame','Чёрное пламя','Золотистая обложка профиля',2500),
 ('cover_night','Полночь','Глубокая тёмная обложка профиля',350),
 ('title_legend','Легенда пламени','Титул для личного профиля',1000)
 on conflict(id) do nothing;
-- An opening action, not proof that the full article was read.
create or replace function public.sf_post_interact(p_post uuid,p_liked boolean,p_view boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_studio_posts p where p.id=p_post and p.published_at<=now()) then raise exception 'Post unavailable' using errcode='42501';end if;
 insert into public.sf_post_engagement(post_id,user_id,liked,viewed) values(p_post,uid,coalesce(p_liked,false),coalesce(p_view,false))
 on conflict(post_id,user_id) do update set liked=coalesce(p_liked,sf_post_engagement.liked),viewed=sf_post_engagement.viewed or coalesce(p_view,false);
 if p_view is true then insert into public.sf_daily_post_opens(user_id,open_date) values(uid,(now() at time zone 'Europe/Moscow')::date) on conflict do nothing;end if;
 return (select jsonb_build_object('post_id',p_post,'likes',count(*) filter(where liked),'views',count(*) filter(where viewed),'liked',coalesce(bool_or(liked) filter(where user_id=uid),false)) from public.sf_post_engagement where post_id=p_post);
end;$$;
create or replace function public.sf_mission_rows(p_uid uuid)
returns table(id text,label text,period text,event_key text,progress int,target int,xp int,sparks int)
language sql stable security definer set search_path='' as $$
 with dates as (select (now() at time zone 'Europe/Moscow')::date AS today),
 bounds as (select today,date_trunc('week',today::timestamp)::date AS week_start from dates),
 stats as (
 select b.*,
 (select count(*)::int from public.sf_daily_visits v where v.user_id=p_uid and v.visit_date=b.today) AS dv,
 (select count(*)::int from public.sf_daily_post_opens o where o.user_id=p_uid and o.open_date=b.today) AS dp,
 (select count(*)::int from public.sf_quest_progress q where q.user_id=p_uid and (q.completed_at at time zone 'Europe/Moscow')::date=b.today) AS dq,
 (select count(*)::int from public.sf_daily_visits v where v.user_id=p_uid and v.visit_date between b.week_start and b.today) AS wv,
 (select count(*)::int from public.sf_daily_post_opens o where o.user_id=p_uid and o.open_date between b.week_start and b.today) AS wp
 from bounds b)
 select x.id,x.label,x.period,'mission:'||x.id||':'||x.date_key::text,x.progress,x.target,x.xp,x.sparks
 from stats s cross join lateral (values
 ('daily_visit','Посетить приложение','daily',s.today,s.dv,1,10,10),
 ('daily_post','Открыть публикацию студии','daily',s.today,s.dp,1,15,15),
 ('daily_quest','Пройти новый этап клада','daily',s.today,s.dq,1,50,50),
 ('daily_bonus','Выполнить вход и открытие публикации','daily',s.today,least(s.dv,1)+least(s.dp,1),2,30,30),
 ('weekly_visits','Посетить приложение в три разных дня','weekly',s.week_start,s.wv,3,100,50),
 ('weekly_posts','Открывать публикации в три разных дня','weekly',s.week_start,s.wp,3,100,50)
 ) x(id,label,period,date_key,progress,target,xp,sparks);
$$;
revoke all on function public.sf_mission_rows(uuid) from public,anon,authenticated;
create or replace function public.sf_claim_mission(p_id text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); m record;
begin
 perform public.sf_sync_progress(uid);
 select * into m from public.sf_mission_rows(uid) where id=p_id;
 if not found or m.progress<m.target then raise exception 'Mission not completed' using errcode='22023';end if;
 insert into public.sf_xp_ledger(user_id,event_key,kind,xp,sparks) values(uid,m.event_key,'mission',m.xp,m.sparks) on conflict(user_id,event_key) do nothing;
end;$$;
create or replace function public.sf_season_xp(p_uid uuid,p_start date,p_end date) returns bigint
language sql stable security definer set search_path='' as $$
 select
 20*(select count(*) from public.sf_daily_visits v where v.user_id=p_uid and v.visit_date between p_start and p_end)
 +15*(select count(*) from public.sf_daily_post_opens o where o.user_id=p_uid and o.open_date between p_start and p_end)
 +100*(select count(*) from public.sf_quest_progress q where q.user_id=p_uid and (q.completed_at at time zone 'Europe/Moscow')::date between p_start and p_end);
$$;
revoke all on function public.sf_season_xp(uuid,date,date) from public,anon,authenticated;
create or replace function public.sf_mission_summary() returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); today date:=(now() at time zone 'Europe/Moscow')::date; season public.sf_seasons%rowtype; sx bigint; season_data jsonb;
begin
 perform public.sf_sync_progress(uid);
 select * into season from public.sf_seasons s where today between s.starts_on and s.ends_on;
 if found then
  sx:=public.sf_season_xp(uid,season.starts_on,season.ends_on);
  season_data:=to_jsonb(season)||jsonb_build_object('xp',sx,'milestones',(select jsonb_agg(jsonb_build_object('threshold',m.threshold,'sparks',m.sparks,'claimed',exists(select 1 from public.sf_xp_ledger l where l.user_id=uid and l.event_key='season:'||season.id::text||':'||m.threshold::text)) order by m.threshold) from (values (100,50),(500,150),(1000,300)) m(threshold,sparks)));
 end if;
 return jsonb_build_object('today',today,'season',season_data,'tasks',(select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('claimed',exists(select 1 from public.sf_xp_ledger l where l.user_id=uid and l.event_key=m.event_key)) order by m.period,m.id),'[]'::jsonb) from public.sf_mission_rows(uid) m));
end;$$;
create or replace function public.sf_claim_season(p_id uuid,p_threshold int) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); season public.sf_seasons%rowtype; today date:=(now() at time zone 'Europe/Moscow')::date; prize int;
begin
 perform public.sf_sync_progress(uid);
 select * into season from public.sf_seasons s where s.id=p_id and today between s.starts_on and s.ends_on;
 if not found or p_threshold is null or p_threshold not in (100,500,1000) then raise exception 'Season reward unavailable';end if;
 if public.sf_season_xp(uid,season.starts_on,season.ends_on)<p_threshold then raise exception 'Milestone not reached' using errcode='22023';end if;
 prize:=case p_threshold when 100 then 50 when 500 then 150 else 300 end;
 insert into public.sf_xp_ledger(user_id,event_key,kind,xp,sparks) values(uid,'season:'||p_id::text||':'||p_threshold::text,'season',0,prize) on conflict(user_id,event_key) do nothing;
end;$$;
create or replace function public.sf_season_leaders() returns table(display_name text,xp bigint)
language sql stable security definer set search_path='' as $$
 select p.display_name,public.sf_season_xp(p.id,s.starts_on,s.ends_on) AS xp
 from public.sf_seasons s cross join public.sf_community_preferences c join public.sf_profiles p on p.id=c.user_id
 where c.leaderboard and (now() at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on
 order by xp desc,p.id limit 50;
$$;
create or replace function public.sf_seasons_admin() returns setof public.sf_seasons language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_seasons order by starts_on desc limit 100;end;$$;
create or replace function public.sf_season_create(p_title text,p_description text,p_start date,p_end date) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();perform pg_advisory_xact_lock(74005104);
 if p_start is null or p_end is null or p_start<(now() at time zone 'Europe/Moscow')::date or p_end<p_start or p_end-p_start>180 then raise exception 'Invalid season dates';end if;
 if exists(select 1 from public.sf_seasons where starts_on<=p_end and ends_on>=p_start) then raise exception 'Season overlaps existing dates';end if;
 insert into public.sf_seasons(title,description,starts_on,ends_on) values(btrim(p_title),coalesce(p_description,''),p_start,p_end);
end;$$;
create or replace function public.sf_my_style() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('frame',frame,'cover',cover,'title',title) from public.sf_profile_styles where user_id=auth.uid()),jsonb_build_object('frame','','cover','','title',''));
$$;
create or replace function public.sf_equip_style(p_slot text,p_id text) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if p_id is null or p_slot is null or not ((p_slot='frame' and p_id in ('','frame_ember','frame_guardian','frame_legend')) or (p_slot='cover' and p_id in ('','cover_flame','cover_night')) or (p_slot='title' and p_id in ('','title_legend'))) then raise exception 'Invalid style';end if;
 if p_id<>'' and not exists(select 1 from public.sf_reward_claims where user_id=uid and reward_id=p_id) then raise exception 'Item not owned' using errcode='42501';end if;
 insert into public.sf_profile_styles(user_id) values(uid) on conflict do nothing;
 update public.sf_profile_styles set frame=case when p_slot='frame' then p_id else frame end,cover=case when p_slot='cover' then p_id else cover end,title=case when p_slot='title' then p_id else title end where user_id=uid;
end;$$;
revoke all on function public.sf_claim_mission(text),public.sf_mission_summary(),public.sf_claim_season(uuid,int),public.sf_season_leaders(),public.sf_seasons_admin(),public.sf_season_create(text,text,date,date),public.sf_my_style(),public.sf_equip_style(text,text) from public,anon,authenticated;
grant execute on function public.sf_claim_mission(text),public.sf_mission_summary(),public.sf_claim_season(uuid,int),public.sf_season_leaders(),public.sf_seasons_admin(),public.sf_season_create(text,text,date,date),public.sf_my_style(),public.sf_equip_style(text,text) to authenticated;
commit;
