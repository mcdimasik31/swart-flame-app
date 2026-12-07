-- Run after 021. All new tables are private; only narrow RPCs expose data.
begin;
create table if not exists public.sf_evo_codes(
 code text primary key check(code ~ '^[A-Z0-9_-]{6,32}$'), xp int not null check(xp between 0 and 1000),
 sparks int not null check(sparks between 0 and 1000), max_uses int not null check(max_uses between 1 and 10000),
 expires_at timestamptz not null, active boolean not null default true, check(xp+sparks>0)
);
create table if not exists public.sf_evo_code_claims(
 code text references public.sf_evo_codes(code), user_id uuid references auth.users(id) on delete cascade,
 claimed_at timestamptz not null default now(), primary key(code,user_id)
);
create table if not exists public.sf_evo_puzzles(
 id uuid primary key default gen_random_uuid(), title text not null, question text not null,
 answer text not null, xp int not null check(xp between 0 and 1000), sparks int not null check(sparks between 0 and 1000),
 active boolean not null default true, created_at timestamptz not null default now(), check(xp+sparks>0)
);
create table if not exists public.sf_evo_attempts(
 user_id uuid references auth.users(id) on delete cascade, kind text not null, attempted_at timestamptz not null default now()
);
create index if not exists sf_evo_attempt_idx on public.sf_evo_attempts(user_id,kind,attempted_at desc);
create table if not exists public.sf_evo_titles(
 user_id uuid primary key references auth.users(id) on delete cascade, title text not null default ''
);
create table if not exists public.sf_evo_messages(
 id uuid primary key default gen_random_uuid(), sender uuid not null references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade, body text not null check(char_length(body) between 1 and 1000),
 created_at timestamptz not null default now(), hidden boolean not null default false, check(sender<>recipient)
);
create index if not exists sf_evo_messages_pair on public.sf_evo_messages(least(sender,recipient),greatest(sender,recipient),created_at desc);
create index if not exists sf_evo_messages_sender on public.sf_evo_messages(sender,created_at desc);
create table if not exists public.sf_evo_reports(
 message_id uuid primary key references public.sf_evo_messages(id) on delete cascade,
 reporter uuid not null references auth.users(id) on delete cascade, resolved boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.sf_evo_clans(
 id uuid primary key default gen_random_uuid(), name text not null check(char_length(btrim(name)) between 3 and 40),
 description text not null check(char_length(description)<=300), owner uuid not null references auth.users(id) on delete cascade,
 active boolean not null default true, created_at timestamptz not null default now()
);
create unique index if not exists sf_evo_clan_name on public.sf_evo_clans(lower(name)) where active;
create table if not exists public.sf_evo_clan_members(
 user_id uuid primary key references auth.users(id) on delete cascade, clan_id uuid not null references public.sf_evo_clans(id) on delete cascade,
 joined_at timestamptz not null default now()
);
create index if not exists sf_evo_clan_members_clan on public.sf_evo_clan_members(clan_id);
do $$ declare t text; begin
 foreach t in array array['sf_evo_codes','sf_evo_code_claims','sf_evo_puzzles','sf_evo_attempts','sf_evo_titles','sf_evo_messages','sf_evo_reports','sf_evo_clans','sf_evo_clan_members'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;

-- Existing ledger and its per-user transaction lock remain the single economy.
create or replace function public.sf_evo_collection_count(p_uid uuid) returns int
language sql stable security definer set search_path='' as $$
 select count(*)::int from public.sf_reward_claims where user_id=p_uid and reward_id in ('frame_ember','frame_guardian','frame_legend');
$$;
create or replace function public.sf_evo_available_titles(p_uid uuid) returns text[]
language sql stable security definer set search_path='' as $$
 select array_remove(array['',case when count(*) filter(where kind='visit')>=7 then 'Верный пламени' end,
 case when count(*) filter(where kind='quest')>=1 then 'Искатель тайн' end,
 case when count(*) filter(where kind='champion')>=1 then 'Чемпион вселенной' end,
 case when coalesce(sum(xp),0)>=4900 then 'Легенда пламени' end,
 case when coalesce(sum(xp),0)>=9900 then 'Бессмертный' end],null)
 from public.sf_xp_ledger where user_id=p_uid;
$$;
create or replace function public.sf_evo_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); day text:=(now() at time zone 'Europe/Moscow')::date::text;
begin
 perform public.sf_sync_progress(uid);
 return jsonb_build_object(
 'chest',coalesce((select sparks from public.sf_xp_ledger where user_id=uid and event_key='evo-chest:'||day),0),
 'collection',public.sf_evo_collection_count(uid),
 'collection_claimed',exists(select 1 from public.sf_xp_ledger where user_id=uid and event_key='evo-collection:frames'),
 'titles',to_jsonb(public.sf_evo_available_titles(uid)),
 'title',coalesce((select title from public.sf_evo_titles where user_id=uid and title=any(public.sf_evo_available_titles(uid))),''),
 'puzzles',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'question',p.question,'xp',p.xp,'sparks',p.sparks,
 'solved',exists(select 1 from public.sf_xp_ledger l where l.user_id=uid and l.event_key='evo-puzzle:'||p.id::text)) order by p.created_at desc),'[]'::jsonb) from (select * from public.sf_evo_puzzles where active order by created_at desc limit 50) p)
 );
end;$$;
create or replace function public.sf_evo_reward(p_action text,p_value text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); day text:=(now() at time zone 'Europe/Moscow')::date::text;
 c public.sf_evo_codes%rowtype; p public.sf_evo_puzzles%rowtype; v text; k text; x int:=0; s int:=0; existing public.sf_xp_ledger%rowtype;
begin
 perform public.sf_sync_progress(uid);
 delete from public.sf_evo_attempts where user_id=uid and attempted_at<now()-interval '1 day';
 if p_action='chest' then
  k:='evo-chest:'||day;x:=10;s:=10+floor(random()*21)::int;
 elsif p_action='collection' then
  k:='evo-collection:frames';x:=100;s:=100;
  if public.sf_evo_collection_count(uid)<>3 then return jsonb_build_object('ok',false,'message','Соберите все три рамки');end if;
 elsif p_action='title' then
  if p_value is null or not p_value=any(public.sf_evo_available_titles(uid)) then raise exception 'Title unavailable';end if;
  insert into public.sf_evo_titles(user_id,title) values(uid,p_value) on conflict(user_id) do update set title=excluded.title;
  return jsonb_build_object('ok',true,'message','Титул сохранён');
 elsif p_action='code' then
  v:=upper(btrim(coalesce(p_value,'')));
  if v !~ '^[A-Z0-9_-]{6,32}$' then return jsonb_build_object('ok',false,'message','Неверный формат кода');end if;
  k:='evo-code:'||v;
  select * into existing from public.sf_xp_ledger where user_id=uid and event_key=k;
  if found then return jsonb_build_object('ok',true,'message','Код уже активирован','xp',existing.xp,'sparks',existing.sparks);end if;
  if (select count(*) from public.sf_evo_attempts where user_id=uid and kind='code' and attempted_at>now()-interval '1 hour')>=10 then return jsonb_build_object('ok',false,'message','Попробуйте через час');end if;
  insert into public.sf_evo_attempts(user_id,kind) values(uid,'code');
  select * into c from public.sf_evo_codes where code=v for update;
  if not found or not c.active or c.expires_at<=now() or (select count(*) from public.sf_evo_code_claims where code=v)>=c.max_uses then return jsonb_build_object('ok',false,'message','Код недоступен');end if;
  insert into public.sf_evo_code_claims(code,user_id) values(v,uid);
  x:=c.xp;s:=c.sparks;
 else raise exception 'Invalid reward action';end if;
 insert into public.sf_xp_ledger(user_id,event_key,kind,xp,sparks) values(uid,k,'evolution',x,s) on conflict(user_id,event_key) do nothing;
 select * into existing from public.sf_xp_ledger where user_id=uid and event_key=k;
 return jsonb_build_object('ok',true,'message','Награда получена','xp',existing.xp,'sparks',existing.sparks);
end;$$;
create or replace function public.sf_evo_solve(p_id uuid,p_answer text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); p public.sf_evo_puzzles%rowtype;
begin
 perform public.sf_sync_progress(uid);
 if exists(select 1 from public.sf_xp_ledger where user_id=uid and event_key='evo-puzzle:'||p_id::text) then return jsonb_build_object('ok',true,'message','Тайна уже раскрыта');end if;
 if p_answer is null or char_length(btrim(p_answer)) not between 1 and 200 then return jsonb_build_object('ok',false,'message','Введите ответ');end if;
 delete from public.sf_evo_attempts where user_id=uid and attempted_at<now()-interval '1 day';
 if (select count(*) from public.sf_evo_attempts where user_id=uid and kind='puzzle' and attempted_at>now()-interval '10 minutes')>=5 then return jsonb_build_object('ok',false,'message','Попробуйте через 10 минут');end if;
 select * into p from public.sf_evo_puzzles where id=p_id and active for share;
 if not found then return jsonb_build_object('ok',false,'message','Тайна недоступна');end if;
 insert into public.sf_evo_attempts(user_id,kind) values(uid,'puzzle');
 if lower(btrim(p_answer))<>p.answer then return jsonb_build_object('ok',false,'message','Ответ неверный');end if;
 insert into public.sf_xp_ledger(user_id,event_key,kind,xp,sparks) values(uid,'evo-puzzle:'||p_id::text,'evolution',p.xp,p.sparks) on conflict do nothing;
 return jsonb_build_object('ok',true,'message','Тайна раскрыта','xp',p.xp,'sparks',p.sparks);
end;$$;

-- Friends-only private messages; block/unfriend/hide immediately prevents access.
create or replace function public.sf_evo_friend(p_uid uuid,p_other uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_uid<>p_other and exists(select 1 from public.sf_friends f where f.accepted and least(f.requester,f.recipient)=least(p_uid,p_other) and greatest(f.requester,f.recipient)=greatest(p_uid,p_other))
 and (select count(*) from public.sf_social_preferences where user_id in(p_uid,p_other) and discoverable)=2
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=p_uid and b.target=p_other) or (b.blocker=p_other and b.target=p_uid));
$$;
create or replace function public.sf_evo_chat(p_other uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at,m.id),'[]'::jsonb) from
 (select id,sender,body,created_at from public.sf_evo_messages where least(sender,recipient)=least(uid,p_other) and greatest(sender,recipient)=greatest(uid,p_other) and not hidden order by created_at desc,id desc limit 100) m);
end;$$;
create or replace function public.sf_evo_send(p_other uuid,p_id uuid,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(74005107);
 if not coalesce(public.sf_evo_friend(uid,p_other),false) then raise exception 'Friend unavailable' using errcode='42501';end if;
 if p_id is null or p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'Invalid message';end if;
 if exists(select 1 from public.sf_evo_messages where id=p_id and sender=uid and recipient=p_other) then return;end if;
 if exists(select 1 from public.sf_evo_messages where sender=uid and created_at>now()-interval '3 seconds') or (select count(*) from public.sf_evo_messages where sender=uid and created_at>now()-interval '1 day')>=100 then raise exception 'Message cooldown' using errcode='PT429';end if;
 insert into public.sf_evo_messages(id,sender,recipient,body) values(p_id,uid,p_other,btrim(p_body));
end;$$;
create or replace function public.sf_evo_report(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_evo_messages where id=p_id and recipient=uid) then raise exception 'Message unavailable' using errcode='42501';end if;
 insert into public.sf_evo_reports(message_id,reporter) values(p_id,uid) on conflict do nothing;
end;$$;

-- One clan per account; explicit opt-in via existing social visibility.
create or replace function public.sf_evo_clans_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_social_preferences where user_id=uid and discoverable) then return '[]'::jsonb;end if;
 return (select coalesce(jsonb_agg(to_jsonb(c) order by c.mine desc,c.name),'[]'::jsonb) from
 (select g.id,g.name,g.description,g.owner=uid as own,exists(select 1 from public.sf_evo_clan_members m where m.user_id=uid and m.clan_id=g.id) as mine,
 (select count(*) from public.sf_evo_clan_members m where m.clan_id=g.id) as members
 from public.sf_evo_clans g where g.active order by mine desc,g.name limit 100) c);
end;$$;
create or replace function public.sf_evo_clan_action(p_action text,p_id uuid default null,p_name text default '',p_description text default '') returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); cid uuid; successor uuid;
begin
 perform pg_advisory_xact_lock(74005107);
 select clan_id into cid from public.sf_evo_clan_members where user_id=uid;
 if p_action='leave' then
  if cid is null then return;end if;
  delete from public.sf_evo_clan_members where user_id=uid;
  if exists(select 1 from public.sf_evo_clans where id=cid and owner=uid) then
   select user_id into successor from public.sf_evo_clan_members where clan_id=cid order by joined_at,user_id limit 1;
   if successor is null then update public.sf_evo_clans set active=false where id=cid;else update public.sf_evo_clans set owner=successor where id=cid;end if;
  end if;
  return;
 end if;
 if not exists(select 1 from public.sf_social_preferences where user_id=uid and discoverable) then raise exception 'Enable social visibility';end if;
 if cid is not null then raise exception 'Leave current clan first';end if;
 if p_action='create' then
  if p_name is null or char_length(btrim(p_name)) not between 3 and 40 or p_description is null or char_length(p_description)>300 then raise exception 'Invalid clan';end if;
  if exists(select 1 from public.sf_evo_clans where owner=uid and created_at>now()-interval '1 day') then raise exception 'Clan cooldown' using errcode='PT429';end if;
  insert into public.sf_evo_clans(name,description,owner) values(btrim(p_name),btrim(p_description),uid) returning id into cid;
 elsif p_action='join' then
  select id into cid from public.sf_evo_clans where id=p_id and active for update;
  if not found or (select count(*) from public.sf_evo_clan_members where clan_id=cid)>=50 then raise exception 'Clan unavailable';end if;
 else raise exception 'Invalid clan action';end if;
 insert into public.sf_evo_clan_members(user_id,clan_id) values(uid,cid);
end;$$;
-- Hiding a profile also removes clan membership using the same existing lock.
create or replace function public.sf_evo_visibility_cleanup() returns trigger
language plpgsql security definer set search_path='' as $$
declare cid uuid; successor uuid;
begin
 if new.discoverable then return new;end if;
 delete from public.sf_evo_clan_members where user_id=new.user_id returning clan_id into cid;
 if cid is not null and exists(select 1 from public.sf_evo_clans where id=cid and owner=new.user_id) then
  select user_id into successor from public.sf_evo_clan_members where clan_id=cid order by joined_at,user_id limit 1;
  if successor is null then update public.sf_evo_clans set active=false where id=cid;else update public.sf_evo_clans set owner=successor where id=cid;end if;
 end if;
 return new;
end;$$;
drop trigger if exists sf_evo_visibility_cleanup on public.sf_social_preferences;
create trigger sf_evo_visibility_cleanup after insert or update of discoverable on public.sf_social_preferences for each row execute function public.sf_evo_visibility_cleanup();

-- Studio can manage rewards, riddles and reported messages, never browse private chats.
create or replace function public.sf_evo_admin_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return jsonb_build_object(
 'can_manage_rewards',public.sf_is_studio_owner(),
 'codes',(select coalesce(jsonb_agg(to_jsonb(c) order by c.expires_at desc),'[]'::jsonb) from (select code,xp,sparks,active,expires_at,max_uses,(select count(*) from public.sf_evo_code_claims r where r.code=x.code) as used from public.sf_evo_codes x where public.sf_is_studio_owner() order by expires_at desc limit 100) c),
 'puzzles',(select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc),'[]'::jsonb) from (select id,title,question,xp,sparks,active,created_at from public.sf_evo_puzzles where public.sf_is_studio_owner() order by created_at desc limit 100) p),
 'reports',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (select m.id,m.body,p.display_name as sender,r.created_at from public.sf_evo_reports r join public.sf_evo_messages m on m.id=r.message_id join public.sf_profiles p on p.id=m.sender where not r.resolved order by r.created_at desc limit 100) r)
 );
end;$$;
create or replace function public.sf_evo_admin(p_action text,p_data jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare v text; x int; s int; lim int; days int; tid uuid; target text;
begin
 perform public.sf_require_creator();
 if p_action in ('code','puzzle','disable_code','disable_puzzle') and not public.sf_is_studio_owner() then raise exception 'A+ required for economy management' using errcode='42501';end if;
 if p_action in ('code','puzzle') then
  x:=(p_data->>'xp')::int;s:=(p_data->>'sparks')::int;
  if x is null or s is null or x not between 0 and 1000 or s not between 0 and 1000 or x+s=0 then raise exception 'Invalid reward';end if;
 end if;
 case p_action
 when 'code' then
  v:=upper(btrim(p_data->>'code'));lim:=(p_data->>'limit')::int;days:=(p_data->>'days')::int;
  if v is null or v !~ '^[A-Z0-9_-]{6,32}$' or lim is null or lim not between 1 and 10000 or days is null or days not between 1 and 365 then raise exception 'Invalid code';end if;
  insert into public.sf_evo_codes(code,xp,sparks,max_uses,expires_at) values(v,x,s,lim,now()+make_interval(days=>days));target:=v;
 when 'puzzle' then
  if coalesce(char_length(btrim(p_data->>'title')),0) not between 1 and 120 or coalesce(char_length(btrim(p_data->>'question')),0) not between 1 and 2000 or coalesce(char_length(btrim(p_data->>'answer')),0) not between 1 and 200 then raise exception 'Invalid puzzle';end if;
  insert into public.sf_evo_puzzles(title,question,answer,xp,sparks) values(btrim(p_data->>'title'),btrim(p_data->>'question'),lower(btrim(p_data->>'answer')),x,s) returning id into tid;target:=tid::text;
 when 'disable_code' then target:=p_data->>'code';update public.sf_evo_codes set active=false where code=target;
 when 'disable_puzzle' then tid:=(p_data->>'id')::uuid;target:=tid::text;update public.sf_evo_puzzles set active=false where id=tid;
 when 'hide_report','dismiss_report' then
  tid:=(p_data->>'id')::uuid;target:=tid::text;
  update public.sf_evo_reports set resolved=true where message_id=tid and not resolved;
  if not found then raise exception 'Report unavailable';end if;
  if p_action='hide_report' then update public.sf_evo_messages set hidden=true where id=tid;end if;
 else raise exception 'Invalid studio action';
 end case;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'evolution:'||p_action,target);
end;$$;
revoke all on function public.sf_evo_collection_count(uuid),public.sf_evo_available_titles(uuid),public.sf_evo_friend(uuid,uuid),public.sf_evo_visibility_cleanup() from public,anon,authenticated;
revoke all on function public.sf_evo_state(),public.sf_evo_reward(text,text),public.sf_evo_solve(uuid,text),public.sf_evo_chat(uuid),public.sf_evo_send(uuid,uuid,text),public.sf_evo_report(uuid),public.sf_evo_clans_list(),public.sf_evo_clan_action(text,uuid,text,text),public.sf_evo_admin_state(),public.sf_evo_admin(text,jsonb) from public,anon,authenticated;
grant execute on function public.sf_evo_state(),public.sf_evo_reward(text,text),public.sf_evo_solve(uuid,text),public.sf_evo_chat(uuid),public.sf_evo_send(uuid,uuid,text),public.sf_evo_report(uuid),public.sf_evo_clans_list(),public.sf_evo_clan_action(text,uuid,text,text),public.sf_evo_admin_state(),public.sf_evo_admin(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
