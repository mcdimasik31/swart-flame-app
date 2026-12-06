-- Run after 015. No changes to existing profile or reward data.
begin;
create table if not exists public.sf_lore(
 id uuid primary key default gen_random_uuid(), category text not null check(category in ('history','characters','places','artifacts','chronology')),
 title text not null check(char_length(btrim(title)) between 1 and 150),
 body text not null check(char_length(btrim(body)) between 1 and 20000),
 image text not null default '' check(char_length(image)<=2000 and (image='' or image like 'https://%')),
 min_xp int not null default 0 check(min_xp between 0 and 1000000),
 published boolean not null default false, updated_at timestamptz not null default now()
);
create table if not exists public.sf_polls(
 id uuid primary key default gen_random_uuid(),post_id uuid not null unique references public.sf_studio_posts(id) on delete cascade,
 question text not null check(char_length(btrim(question)) between 1 and 200),
 options text[] not null check(cardinality(options) between 2 and 6),
 closes_at timestamptz not null,closed boolean not null default false
);
create table if not exists public.sf_poll_votes(
 poll_id uuid not null references public.sf_polls(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,
 choice int not null check(choice between 1 and 6),primary key(poll_id,user_id)
);
alter table public.sf_lore enable row level security;
alter table public.sf_polls enable row level security;
alter table public.sf_poll_votes enable row level security;
revoke all on public.sf_lore,public.sf_polls,public.sf_poll_votes from public,anon,authenticated;
grant all on public.sf_lore,public.sf_polls,public.sf_poll_votes to service_role;
create or replace function public.sf_lore_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); xp_total bigint:=0;
begin
 if uid is not null then
  perform public.sf_sync_progress(uid);
  select coalesce(sum(xp),0) into xp_total from public.sf_xp_ledger where user_id=uid;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'category',l.category,'title',l.title,'body',case when l.min_xp<=xp_total then l.body else '' end,'image',case when l.min_xp<=xp_total then l.image else '' end,'min_xp',l.min_xp,'locked',l.min_xp>xp_total) order by l.category,l.title),'[]'::jsonb) from (select * from public.sf_lore where published order by category,title,id limit 300) l);
end;$$;
create or replace function public.sf_lore_admin() returns setof public.sf_lore language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_lore order by updated_at desc limit 300;end;$$;
create or replace function public.sf_lore_save(p_id uuid,p_category text,p_title text,p_body text,p_image text,p_min_xp int,p_published boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
 perform public.sf_require_creator();
 if p_id is null then insert into public.sf_lore(category,title,body,image,min_xp,published) values(p_category,btrim(p_title),btrim(p_body),coalesce(p_image,''),p_min_xp,p_published) returning id into rid;
 else update public.sf_lore set category=p_category,title=btrim(p_title),body=btrim(p_body),image=coalesce(p_image,''),min_xp=p_min_xp,published=p_published,updated_at=now() where id=p_id returning id into rid;end if;
 if rid is null then raise exception 'Entry not found';end if;return rid;
end;$$;
create or replace function public.sf_poll_get(p_post uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'question',p.question,'options',to_jsonb(p.options),'closed',p.closed or p.closes_at<=now(),'closes_at',p.closes_at,
 'mine',(select v.choice from public.sf_poll_votes v where v.poll_id=p.id and v.user_id=auth.uid()),
 'counts',case when p.closed or p.closes_at<=now() or exists(select 1 from public.sf_poll_votes v where v.poll_id=p.id and v.user_id=auth.uid()) then
 (select jsonb_agg((select count(*) from public.sf_poll_votes v where v.poll_id=p.id and v.choice=o.idx) order by o.idx) from generate_subscripts(p.options,1) as o(idx)) else null end)
 from public.sf_polls p join public.sf_studio_posts s on s.id=p.post_id where p.post_id=p_post and s.published_at<=now();
$$;
create or replace function public.sf_poll_vote(p_id uuid,p_choice int) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); p public.sf_polls%rowtype;
begin
 select * into p from public.sf_polls where id=p_id for update;
 if not found or p.closed or p.closes_at<=now() or p_choice is null or p_choice<1 or p_choice>cardinality(p.options) then raise exception 'Poll unavailable' using errcode='22023';end if;
 if not exists(select 1 from public.sf_studio_posts s where s.id=p.post_id and s.published_at<=now()) then raise exception 'Post unavailable';end if;
 insert into public.sf_poll_votes(poll_id,user_id,choice) values(p_id,uid,p_choice) on conflict(poll_id,user_id) do nothing;
end;$$;
create or replace function public.sf_poll_create(p_post uuid,p_question text,p_options text[],p_closes timestamptz) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 if p_options is null or cardinality(p_options) not between 2 and 6 or exists(select 1 from unnest(p_options) o where o is null or char_length(btrim(o)) not between 1 and 100) or (select count(distinct lower(btrim(o))) from unnest(p_options) o)<>cardinality(p_options) or p_closes is null or p_closes<=now() or p_closes>now()+interval '90 days' then raise exception 'Invalid poll' using errcode='22023';end if;
 insert into public.sf_polls(post_id,question,options,closes_at) values(p_post,btrim(p_question),p_options,p_closes);
end;$$;
create or replace function public.sf_polls_admin() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return (select coalesce(jsonb_agg(to_jsonb(p) order by p.closes_at desc),'[]'::jsonb) from (select p.id,p.question,p.post_id,p.closes_at,(p.closed or p.closes_at<=now()) as closed,(select count(*) from public.sf_poll_votes v where v.poll_id=p.id) as votes from public.sf_polls p order by p.closes_at desc limit 100) p);end;$$;
create or replace function public.sf_poll_close(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();update public.sf_polls set closed=true where id=p_id;end;$$;
revoke all on function public.sf_lore_list(),public.sf_lore_admin(),public.sf_lore_save(uuid,text,text,text,text,int,boolean),public.sf_poll_get(uuid),public.sf_poll_vote(uuid,int),public.sf_poll_create(uuid,text,text[],timestamptz),public.sf_polls_admin(),public.sf_poll_close(uuid) from public,anon,authenticated;
grant execute on function public.sf_lore_list(),public.sf_poll_get(uuid) to anon,authenticated;
grant execute on function public.sf_lore_admin(),public.sf_lore_save(uuid,text,text,text,text,int,boolean),public.sf_poll_vote(uuid,int),public.sf_poll_create(uuid,text,text[],timestamptz),public.sf_polls_admin(),public.sf_poll_close(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
