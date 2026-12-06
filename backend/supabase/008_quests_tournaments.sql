-- Apply after 001–007. No sample games, answers or entrants are inserted.
begin;
create table if not exists public.sf_quest_steps(
 id uuid primary key default gen_random_uuid(), step_no int not null unique check(step_no between 1 and 500),
 title text not null check(char_length(title) between 1 and 200), task text not null check(char_length(task) between 1 and 10000),
 hint text not null default '' check(char_length(hint)<=3000), answer text not null check(char_length(answer) between 1 and 300)
);
create table if not exists public.sf_quest_progress(
 user_id uuid not null references auth.users(id) on delete cascade, step_id uuid not null references public.sf_quest_steps(id) on delete cascade,
 completed_at timestamptz not null default now(),primary key(user_id,step_id)
);
create table if not exists public.sf_quest_attempts(
 user_id uuid primary key references auth.users(id) on delete cascade,last_attempt timestamptz not null
);
alter table public.sf_quest_steps enable row level security;
alter table public.sf_quest_progress enable row level security;
alter table public.sf_quest_attempts enable row level security;
revoke all on public.sf_quest_steps,public.sf_quest_progress,public.sf_quest_attempts from public,anon,authenticated;
grant all on public.sf_quest_steps,public.sf_quest_progress,public.sf_quest_attempts to service_role;
create or replace function public.sf_quest_list() returns table(id uuid,step_no int,title text,task text,hint text,state text)
language sql stable security definer set search_path='' as $$
 with steps as (select s.*,exists(select 1 from public.sf_quest_progress p where p.step_id=s.id and p.user_id=auth.uid()) done from public.sf_quest_steps s),
 next_step as (select min(step_no) n from steps where not done)
 select s.id,s.step_no,s.title,case when s.done or s.step_no=n.n then s.task else '' end,
 case when s.done or s.step_no=n.n then s.hint else '' end,
 case when s.done then 'done' when s.step_no=n.n then 'open' else 'locked' end
 from steps s cross join next_step n order by s.step_no;
$$;
create or replace function public.sf_quest_answer(p_id uuid,p_answer text) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); expected text; last_try timestamptz;
begin
 if p_answer is null or char_length(btrim(p_answer)) not between 1 and 300 then raise exception 'Invalid answer';end if;
 perform pg_advisory_xact_lock(hashtextextended('quest:'||uid::text,0));
 if exists(select 1 from public.sf_quest_progress where user_id=uid and step_id=p_id) then return true;end if;
 select s.answer into expected from public.sf_quest_steps s where s.id=p_id and s.step_no=(select min(q.step_no) from public.sf_quest_steps q where not exists(select 1 from public.sf_quest_progress p where p.user_id=uid and p.step_id=q.id));
 if not found then raise exception 'Step locked' using errcode='42501';end if;
 select last_attempt into last_try from public.sf_quest_attempts where user_id=uid;
 if last_try>now()-interval '5 seconds' then raise exception 'Quest cooldown' using errcode='PT429';end if;
 insert into public.sf_quest_attempts values(uid,now()) on conflict(user_id) do update set last_attempt=excluded.last_attempt;
 if lower(btrim(expected))<>lower(btrim(p_answer)) then return false;end if;
 insert into public.sf_quest_progress(user_id,step_id) values(uid,p_id) on conflict do nothing;
 return true;
end;$$;
create or replace function public.sf_quest_admin() returns setof public.sf_quest_steps
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_quest_steps order by step_no;end;$$;
create or replace function public.sf_quest_save(p_id uuid,p_no int,p_title text,p_task text,p_hint text,p_answer text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform public.sf_require_creator();
 if p_id is null then insert into public.sf_quest_steps(step_no,title,task,hint,answer) values(p_no,btrim(p_title),p_task,p_hint,btrim(p_answer)) returning id into result;
 else update public.sf_quest_steps set step_no=p_no,title=btrim(p_title),task=p_task,hint=p_hint,answer=btrim(p_answer) where id=p_id returning id into result;
 if not found then raise exception 'Step not found';end if;end if;
 return result;
end;$$;
-- Single elimination, 2/4/8/16 entrants, stable seeding by registration.
create table if not exists public.sf_tournaments(
 id uuid primary key default gen_random_uuid(),title text not null check(char_length(title) between 1 and 200),
 rules text not null check(char_length(rules) between 1 and 10000),prize text not null default '' check(char_length(prize)<=1000),
 starts_at timestamptz not null, capacity int not null check(capacity in (2,4,8,16)),
 state text not null default 'registration' check(state in ('registration','playing','finished','cancelled'))
);
create table if not exists public.sf_tournament_entries(
 tournament_id uuid not null references public.sf_tournaments(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null, registered_at timestamptz not null default now(), primary key(tournament_id,user_id)
);
create table if not exists public.sf_tournament_matches(
 id uuid primary key default gen_random_uuid(),tournament_id uuid not null references public.sf_tournaments(id) on delete cascade,
 round_no int not null, slot int not null, player_a uuid,player_b uuid,winner uuid,
 unique(tournament_id,round_no,slot)
);
alter table public.sf_tournaments enable row level security;
alter table public.sf_tournament_entries enable row level security;
alter table public.sf_tournament_matches enable row level security;
revoke all on public.sf_tournaments,public.sf_tournament_entries,public.sf_tournament_matches from public,anon,authenticated;
grant all on public.sf_tournaments,public.sf_tournament_entries,public.sf_tournament_matches to service_role;
create or replace function public.sf_tournament_list() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('registered',(select count(*) from public.sf_tournament_entries e where e.tournament_id=t.id),'joined',exists(select 1 from public.sf_tournament_entries e where e.tournament_id=t.id and e.user_id=auth.uid())) order by t.starts_at desc),'[]'::jsonb) from (select * from public.sf_tournaments order by starts_at desc limit 100) t;
$$;
create or replace function public.sf_tournament_bracket(p_id uuid) returns table(id uuid,round_no int,slot int,a_name text,b_name text,winner_name text)
language sql stable security definer set search_path='' as $$
 select m.id,m.round_no,m.slot,a.display_name,b.display_name,w.display_name from public.sf_tournament_matches m
 left join public.sf_tournament_entries a on a.tournament_id=m.tournament_id and a.user_id=m.player_a
 left join public.sf_tournament_entries b on b.tournament_id=m.tournament_id and b.user_id=m.player_b
 left join public.sf_tournament_entries w on w.tournament_id=m.tournament_id and w.user_id=m.winner
 where m.tournament_id=p_id order by m.round_no,m.slot;
$$;
create or replace function public.sf_tournament_join(p_id uuid,p_join boolean) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); t public.sf_tournaments%rowtype;
begin
 select * into t from public.sf_tournaments where id=p_id for update;
 if not found or t.state<>'registration' or now()>=t.starts_at then raise exception 'Registration closed';end if;
 if not p_join then delete from public.sf_tournament_entries where tournament_id=p_id and user_id=uid;return;end if;
 if exists(select 1 from public.sf_tournament_entries where tournament_id=p_id and user_id=uid) then return;end if;
 if (select count(*) from public.sf_tournament_entries where tournament_id=p_id)>=t.capacity then raise exception 'Tournament full';end if;
 insert into public.sf_tournament_entries(tournament_id,user_id,display_name) select p_id,uid,display_name from public.sf_profiles where id=uid;
end;$$;
create or replace function public.sf_tournament_create(p_title text,p_rules text,p_prize text,p_start timestamptz,p_capacity int) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin perform public.sf_require_creator();if p_start<=now() then raise exception 'Start must be in future';end if;
 insert into public.sf_tournaments(title,rules,prize,starts_at,capacity) values(btrim(p_title),p_rules,p_prize,p_start,p_capacity) returning id into result;return result;end;$$;
create or replace function public.sf_tournament_start(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare t public.sf_tournaments%rowtype; players uuid[]; i int; r int:=1; slots int;
begin perform public.sf_require_creator();
 select * into t from public.sf_tournaments where id=p_id for update;
 if not found or t.state<>'registration' then raise exception 'Tournament unavailable';end if;
 select array_agg(user_id order by registered_at,user_id) into players from public.sf_tournament_entries where tournament_id=p_id;
 if coalesce(cardinality(players),0)<>t.capacity then raise exception 'Full bracket required';end if;
 slots:=t.capacity/2;
 while slots>=1 loop
 for i in 1..slots loop
 insert into public.sf_tournament_matches(tournament_id,round_no,slot,player_a,player_b) values(p_id,r,i,case when r=1 then players[i*2-1] end,case when r=1 then players[i*2] end);
 end loop;
 slots:=slots/2;r:=r+1;
 end loop;
 update public.sf_tournaments set state='playing' where id=p_id;
end;$$;
create or replace function public.sf_tournament_result(p_match uuid,p_side int) returns void
language plpgsql security definer set search_path='' as $$
declare m public.sf_tournament_matches%rowtype; t public.sf_tournaments%rowtype; win uuid; tid uuid;
begin perform public.sf_require_creator();
 select tournament_id into tid from public.sf_tournament_matches where id=p_match;
 select * into t from public.sf_tournaments where id=tid for update;
 select * into m from public.sf_tournament_matches where id=p_match for update;
 if not found or t.state<>'playing' or m.winner is not null or m.player_a is null or m.player_b is null or p_side is null or p_side not in (1,2) then raise exception 'Match unavailable';end if;
 win:=case when p_side=1 then m.player_a else m.player_b end;
 update public.sf_tournament_matches set winner=win where id=p_match;
 if exists(select 1 from public.sf_tournament_matches where tournament_id=tid and round_no=m.round_no+1 and slot=(m.slot+1)/2) then
 if m.slot%2=1 then update public.sf_tournament_matches set player_a=win where tournament_id=tid and round_no=m.round_no+1 and slot=(m.slot+1)/2;
 else update public.sf_tournament_matches set player_b=win where tournament_id=tid and round_no=m.round_no+1 and slot=(m.slot+1)/2;end if;
 else update public.sf_tournaments set state='finished' where id=tid;end if;
end;$$;
create or replace function public.sf_tournament_cancel(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();update public.sf_tournaments set state='cancelled' where id=p_id and state='registration';end;$$;
revoke all on function public.sf_quest_list(),public.sf_quest_answer(uuid,text),public.sf_quest_admin(),public.sf_quest_save(uuid,int,text,text,text,text),public.sf_tournament_list(),public.sf_tournament_bracket(uuid),public.sf_tournament_join(uuid,boolean),public.sf_tournament_create(text,text,text,timestamptz,int),public.sf_tournament_start(uuid),public.sf_tournament_result(uuid,int),public.sf_tournament_cancel(uuid) from public,anon,authenticated;
grant execute on function public.sf_quest_list(),public.sf_tournament_list(),public.sf_tournament_bracket(uuid) to anon,authenticated;
grant execute on function public.sf_quest_answer(uuid,text),public.sf_quest_admin(),public.sf_quest_save(uuid,int,text,text,text,text),public.sf_tournament_join(uuid,boolean),public.sf_tournament_create(text,text,text,timestamptz,int),public.sf_tournament_start(uuid),public.sf_tournament_result(uuid,int),public.sf_tournament_cancel(uuid) to authenticated;
commit;
