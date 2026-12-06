-- Apply after 001–010. Virtual rewards only, no monetary value.
begin;
create table if not exists public.sf_xp_ledger(
 user_id uuid not null references auth.users(id) on delete cascade,
 event_key text not null, kind text not null, xp int not null check(xp>=0), sparks int not null check(sparks>=0),
 created_at timestamptz not null default now(), primary key(user_id,event_key)
);
create table if not exists public.sf_virtual_rewards(
 id text primary key check(id ~ '^[a-z0-9_-]{1,60}$'), title text not null check(char_length(title) between 1 and 100),
 description text not null default '', cost int not null check(cost between 1 and 100000), active boolean not null default true
);
create table if not exists public.sf_reward_claims(
 user_id uuid not null references auth.users(id) on delete cascade,
 reward_id text not null references public.sf_virtual_rewards(id), cost int not null check(cost>0), claimed_at timestamptz not null default now(),
 primary key(user_id,reward_id)
);
create table if not exists public.sf_community_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade, leaderboard boolean not null default false
);
create table if not exists public.sf_comments(
 id uuid primary key default gen_random_uuid(), post_id uuid not null references public.sf_studio_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, body text not null check(char_length(btrim(body)) between 1 and 1000),
 state text not null default 'pending' check(state in ('pending','approved','rejected')), pinned boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.sf_comment_reports(
 comment_id uuid not null references public.sf_comments(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(comment_id,user_id)
);
alter table public.sf_xp_ledger enable row level security;
alter table public.sf_virtual_rewards enable row level security;
alter table public.sf_reward_claims enable row level security;
alter table public.sf_community_preferences enable row level security;
alter table public.sf_comments enable row level security;
alter table public.sf_comment_reports enable row level security;
revoke all on public.sf_xp_ledger,public.sf_virtual_rewards,public.sf_reward_claims,public.sf_community_preferences,public.sf_comments,public.sf_comment_reports from public,anon,authenticated;
grant all on public.sf_xp_ledger,public.sf_virtual_rewards,public.sf_reward_claims,public.sf_community_preferences,public.sf_comments,public.sf_comment_reports to service_role;
create index if not exists sf_comments_post on public.sf_comments(post_id,state,pinned desc,created_at desc);
create index if not exists sf_comments_user on public.sf_comments(user_id,created_at desc);
insert into public.sf_virtual_rewards(id,title,description,cost) values
 ('ember','Искра вселенной','Коллекционный виртуальный знак',100),
 ('guardian','Знак хранителя','Коллекционный виртуальный знак',500),
 ('legend','Пламя легенды','Коллекционный виртуальный знак',1500)
 on conflict(id) do nothing;
-- Internal function; never accepts arbitrary events or amounts from clients.
create or replace function public.sf_sync_progress(p_uid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('sf-progress:'||p_uid::text,0));
 insert into public.sf_xp_ledger(user_id,event_key,kind,xp,sparks)
 select p_uid,'visit:'||v.visit_date::text,'visit',20,10 from public.sf_daily_visits v where v.user_id=p_uid
 union all select p_uid,'quest:'||q.step_id::text,'quest',100,50 from public.sf_quest_progress q where q.user_id=p_uid
 union all select p_uid,'tournament:'||e.tournament_id::text,'tournament',100,50 from public.sf_tournament_entries e join public.sf_tournaments t on t.id=e.tournament_id where e.user_id=p_uid and t.state='finished'
 union all select p_uid,'champion:'||m.tournament_id::text,'champion',1000,500 from public.sf_tournament_matches m join public.sf_tournaments t on t.id=m.tournament_id where m.winner=p_uid and t.state='finished' and not exists(select 1 from public.sf_tournament_matches later where later.tournament_id=m.tournament_id and later.round_no>m.round_no)
 on conflict(user_id,event_key) do nothing;
end;$$;
revoke all on function public.sf_sync_progress(uuid) from public,anon,authenticated;
create or replace function public.sf_progress_summary() returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); result jsonb;
begin
 perform public.sf_sync_progress(uid);
 select jsonb_build_object('xp',coalesce(sum(xp),0),'earned',coalesce(sum(sparks),0),
 'balance',coalesce(sum(sparks),0)-(select coalesce(sum(cost),0) from public.sf_reward_claims where user_id=uid),
 'visits',count(*) filter(where kind='visit'),'quests',count(*) filter(where kind='quest'),
 'tournaments',count(*) filter(where kind='tournament'),'wins',count(*) filter(where kind='champion'),
 'leaderboard',coalesce((select leaderboard from public.sf_community_preferences where user_id=uid),false),
 'rewards',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'description',r.description,'cost',r.cost,'owned',c.reward_id is not null) order by r.cost,r.id),'[]'::jsonb) from public.sf_virtual_rewards r left join public.sf_reward_claims c on c.reward_id=r.id and c.user_id=uid where r.active or c.reward_id is not null),
 'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.event_key),'[]'::jsonb) from (select event_key,kind,xp,sparks,created_at from public.sf_xp_ledger where user_id=uid order by created_at desc,event_key limit 30) h))
 into result from public.sf_xp_ledger where user_id=uid;
 return result;
end;$$;
create or replace function public.sf_claim_reward(p_id text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); price int; balance bigint;
begin
 perform public.sf_sync_progress(uid);
 if exists(select 1 from public.sf_reward_claims where user_id=uid and reward_id=p_id) then return;end if;
 select cost into price from public.sf_virtual_rewards where id=p_id and active for share;
 if not found then raise exception 'Reward unavailable';end if;
 select coalesce(sum(sparks),0)-(select coalesce(sum(cost),0) from public.sf_reward_claims where user_id=uid) into balance from public.sf_xp_ledger where user_id=uid;
 if balance<price then raise exception 'Insufficient sparks' using errcode='22023';end if;
 insert into public.sf_reward_claims(user_id,reward_id,cost) values(uid,p_id,price);
end;$$;
create or replace function public.sf_set_leaderboard(p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 insert into public.sf_community_preferences values(uid,coalesce(p_enabled,false)) on conflict(user_id) do update set leaderboard=excluded.leaderboard;
end;$$;
create or replace function public.sf_leaderboard() returns table(display_name text,xp bigint)
language sql stable security definer set search_path='' as $$
 select p.display_name,coalesce(sum(l.xp),0)::bigint from public.sf_community_preferences c join public.sf_profiles p on p.id=c.user_id
 left join public.sf_xp_ledger l on l.user_id=p.id where c.leaderboard group by p.id,p.display_name order by sum(l.xp) desc nulls last,p.id limit 50;
$$;
create or replace function public.sf_profile_rename(p_name text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if p_name is null or char_length(btrim(p_name)) not between 1 and 60 then raise exception 'Invalid name' using errcode='22023';end if;
 update public.sf_profiles set display_name=btrim(p_name) where id=uid;
end;$$;
create or replace function public.sf_rewards_admin() returns setof public.sf_virtual_rewards
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_virtual_rewards order by cost,id limit 100;end;$$;
create or replace function public.sf_reward_save(p_id text,p_title text,p_description text,p_cost int,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 insert into public.sf_virtual_rewards(id,title,description,cost,active) values(p_id,btrim(p_title),left(coalesce(p_description,''),1000),p_cost,p_active)
 on conflict(id) do update set title=excluded.title,description=excluded.description,cost=excluded.cost,active=excluded.active;
end;$$;
create or replace function public.sf_comments_list(p_post uuid) returns table(id uuid,display_name text,body text,state text,pinned boolean,created_at timestamptz,own boolean,creator boolean)
language sql stable security definer set search_path='' as $$
 select c.id,p.display_name,c.body,c.state,c.pinned,c.created_at,c.user_id=auth.uid() and auth.uid() is not null,p.role='creator'
 from public.sf_comments c join public.sf_profiles p on p.id=c.user_id join public.sf_studio_posts s on s.id=c.post_id
 where c.post_id=p_post and s.published_at<=now() and (c.state='approved' or c.user_id=auth.uid()) order by c.pinned desc,c.created_at desc limit 100;
$$;
create or replace function public.sf_comment_submit(p_post uuid,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(hashtextextended('sf-comment:'||uid::text,0));
 if not exists(select 1 from public.sf_studio_posts where id=p_post and published_at<=now()) then raise exception 'Post unavailable';end if;
 if exists(select 1 from public.sf_comments where user_id=uid and created_at>now()-interval '15 seconds') or (select count(*) from public.sf_comments where user_id=uid and created_at>now()-interval '1 day')>=30 then raise exception 'Comment cooldown' using errcode='PT429';end if;
 insert into public.sf_comments(post_id,user_id,body) values(p_post,uid,btrim(p_body));
end;$$;
create or replace function public.sf_comment_report(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_comments c join public.sf_studio_posts p on p.id=c.post_id where c.id=p_id and c.state='approved' and c.user_id<>uid and p.published_at<=now()) then raise exception 'Comment unavailable';end if;
 insert into public.sf_comment_reports(comment_id,user_id) values(p_id,uid) on conflict do nothing;
end;$$;
create or replace function public.sf_comment_queue() returns table(id uuid,post_title text,display_name text,body text,state text,pinned boolean,reports bigint)
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();
 return query select c.id,s.title,p.display_name,c.body,c.state,c.pinned,(select count(*) from public.sf_comment_reports r where r.comment_id=c.id) from public.sf_comments c join public.sf_profiles p on p.id=c.user_id join public.sf_studio_posts s on s.id=c.post_id order by (c.state='pending') desc,6 desc,c.created_at desc limit 100;
end;$$;
create or replace function public.sf_comment_moderate(p_id uuid,p_state text,p_pinned boolean) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 if p_state not in ('approved','rejected') then raise exception 'Invalid state';end if;
 update public.sf_comments set state=p_state,pinned=(p_state='approved' and coalesce(p_pinned,false)) where id=p_id;
end;$$;
revoke all on function public.sf_progress_summary(),public.sf_claim_reward(text),public.sf_set_leaderboard(boolean),public.sf_leaderboard(),public.sf_profile_rename(text),public.sf_rewards_admin(),public.sf_reward_save(text,text,text,int,boolean),public.sf_comments_list(uuid),public.sf_comment_submit(uuid,text),public.sf_comment_report(uuid),public.sf_comment_queue(),public.sf_comment_moderate(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.sf_progress_summary(),public.sf_claim_reward(text),public.sf_set_leaderboard(boolean),public.sf_leaderboard(),public.sf_profile_rename(text),public.sf_rewards_admin(),public.sf_reward_save(text,text,text,int,boolean),public.sf_comment_submit(uuid,text),public.sf_comment_report(uuid),public.sf_comment_queue(),public.sf_comment_moderate(uuid,text,boolean) to authenticated;
grant execute on function public.sf_comments_list(uuid) to anon,authenticated;
commit;
