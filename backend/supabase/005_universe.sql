-- Apply after 001–004. Existing data remains intact.
begin;
alter table public.sf_studio_posts add column if not exists pinned boolean not null default false;
alter table public.sf_studio_posts add column if not exists event_at timestamptz;
alter table public.sf_studio_posts add column if not exists story_until timestamptz;
drop policy if exists sf_studio_posts_public on public.sf_studio_posts;
create policy sf_studio_posts_public on public.sf_studio_posts for select to anon,authenticated using(published_at<=now());
create index if not exists sf_studio_posts_feed on public.sf_studio_posts(pinned desc,published_at desc);
create or replace function public.sf_studio_save_post_v2(p_id uuid,p_kind text,p_title text,p_body text,p_image text,p_publish_at timestamptz,p_pinned boolean,p_event_at timestamptz,p_story boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; publication timestamptz;
begin
 perform public.sf_require_creator();
 if p_id is not null then
 select published_at into publication from public.sf_studio_posts where id=p_id;
 if not found then raise exception 'Post not found';end if;
 end if;
 publication:=coalesce(p_publish_at,publication,now());
 if publication>now()+interval '1 year' then raise exception 'Publication date too far ahead';end if;
 if p_story and coalesce(p_image,'')='' then raise exception 'Story image required';end if;
 if p_id is null then
 insert into public.sf_studio_posts(kind,title,body,image,published_at,pinned,event_at,story_until)
 values(p_kind,btrim(p_title),btrim(p_body),coalesce(p_image,''),publication,coalesce(p_pinned,false),p_event_at,case when p_story then publication+interval '24 hours' end)
 returning id into result;
 else
 update public.sf_studio_posts set kind=p_kind,title=btrim(p_title),body=btrim(p_body),image=coalesce(p_image,''),published_at=publication,pinned=coalesce(p_pinned,false),event_at=p_event_at,story_until=case when p_story then publication+interval '24 hours' end where id=p_id returning id into result;
 end if;
 return result;
end;$$;
create or replace function public.sf_studio_posts_all() returns setof public.sf_studio_posts
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_studio_posts order by published_at desc limit 200;end;$$;
revoke all on function public.sf_studio_save_post_v2(uuid,text,text,text,text,timestamptz,boolean,timestamptz,boolean),public.sf_studio_posts_all() from public,anon,authenticated;
grant execute on function public.sf_studio_save_post_v2(uuid,text,text,text,text,timestamptz,boolean,timestamptz,boolean),public.sf_studio_posts_all() to authenticated;
create table if not exists public.sf_post_engagement(
 post_id uuid not null references public.sf_studio_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 liked boolean not null default false, viewed boolean not null default false,
 primary key(post_id,user_id)
);
alter table public.sf_post_engagement enable row level security;
revoke all on public.sf_post_engagement from public,anon,authenticated;
grant all on public.sf_post_engagement to service_role;
create or replace function public.sf_feed_metrics() returns table(post_id uuid,likes bigint,views bigint,liked boolean)
language sql stable security definer set search_path='' as $$
 select p.id,count(e.user_id) filter(where e.liked),count(e.user_id) filter(where e.viewed),
 coalesce(bool_or(e.liked) filter(where e.user_id=auth.uid()),false)
 from (select id from public.sf_studio_posts where published_at<=now() order by pinned desc,published_at desc limit 100) p
 left join public.sf_post_engagement e on e.post_id=p.id group by p.id;
$$;
create or replace function public.sf_post_interact(p_post uuid,p_liked boolean,p_view boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'Verified account required' using errcode='42501';end if;
 if not exists(select 1 from public.sf_studio_posts p where p.id=p_post and p.published_at<=now()) then raise exception 'Post unavailable' using errcode='42501';end if;
 insert into public.sf_post_engagement(post_id,user_id,liked,viewed) values(p_post,uid,coalesce(p_liked,false),coalesce(p_view,false))
 on conflict(post_id,user_id) do update set liked=coalesce(p_liked,sf_post_engagement.liked),viewed=sf_post_engagement.viewed or coalesce(p_view,false);
 return (select jsonb_build_object('post_id',p_post,'likes',count(*) filter(where liked),'views',count(*) filter(where viewed),'liked',coalesce(bool_or(liked) filter(where user_id=uid),false)) from public.sf_post_engagement where post_id=p_post);
end;$$;
revoke all on function public.sf_feed_metrics(),public.sf_post_interact(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.sf_feed_metrics() to anon,authenticated;
grant execute on function public.sf_post_interact(uuid,boolean,boolean) to authenticated;
create table if not exists public.sf_studio_catalog(
 id uuid primary key default gen_random_uuid(),
 section text not null check(section in ('books','tracks','merch','treasure','tournament','game','events')),
 title text not null check(char_length(title) between 1 and 200),
 body text not null default '' check(char_length(body)<=10000),
 image text not null default '' check(char_length(image)<=2000 and (image='' or image like 'https://%')),
 read_url text not null default '' check(char_length(read_url)<=2000 and (read_url='' or read_url like 'https://%')),
 buy_url text not null default '' check(char_length(buy_url)<=2000 and (buy_url='' or buy_url like 'https://%')),
 audio text not null default '' check(char_length(audio)<=2000 and (audio='' or audio like 'https://%')),
 updated_at timestamptz not null default now()
);
alter table public.sf_studio_catalog enable row level security;
revoke all on public.sf_studio_catalog from public,anon,authenticated;
grant select on public.sf_studio_catalog to anon,authenticated;
grant all on public.sf_studio_catalog to service_role;
drop policy if exists sf_studio_catalog_public on public.sf_studio_catalog;
create policy sf_studio_catalog_public on public.sf_studio_catalog for select to anon,authenticated using(true);
create or replace function public.sf_catalog_save(p_id uuid,p_section text,p_title text,p_body text,p_image text,p_read text,p_buy text,p_audio text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform public.sf_require_creator();
 if p_id is null then
 insert into public.sf_studio_catalog(section,title,body,image,read_url,buy_url,audio) values(p_section,btrim(p_title),p_body,p_image,p_read,p_buy,p_audio) returning id into result;
 else
 update public.sf_studio_catalog set section=p_section,title=btrim(p_title),body=p_body,image=p_image,read_url=p_read,buy_url=p_buy,audio=p_audio,updated_at=now() where id=p_id returning id into result;
 if result is null then raise exception 'Item not found';end if;
 end if;
 return result;
end;$$;
create or replace function public.sf_catalog_delete(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();delete from public.sf_studio_catalog where id=p_id;end;$$;
create table if not exists public.sf_studio_audit(
 id bigint generated always as identity primary key,
 actor uuid references auth.users(id) on delete set null,
 action text not null,target text not null,created_at timestamptz not null default now()
);
alter table public.sf_studio_audit enable row level security;
revoke all on public.sf_studio_audit from public,anon,authenticated;
grant all on public.sf_studio_audit to service_role;
create or replace function public.sf_audit_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare row_data jsonb;
begin
 if tg_op='DELETE' then row_data:=to_jsonb(old);else row_data:=to_jsonb(new);end if;
 insert into public.sf_studio_audit(actor,action,target)
 values(auth.uid(),tg_table_name||':'||tg_op,coalesce(row_data->>'id',row_data->>'month_start',''));
 if tg_op='DELETE' then return old;end if;
 return new;
end;$$;
revoke all on function public.sf_audit_change() from public,anon,authenticated;
drop trigger if exists sf_audit_posts on public.sf_studio_posts;
create trigger sf_audit_posts after insert or update or delete on public.sf_studio_posts for each row execute function public.sf_audit_change();
drop trigger if exists sf_audit_rewards on public.sf_monthly_rewards;
create trigger sf_audit_rewards after insert or update or delete on public.sf_monthly_rewards for each row execute function public.sf_audit_change();
drop trigger if exists sf_audit_dispatch on public.sf_studio_dispatch;
create trigger sf_audit_dispatch after insert on public.sf_studio_dispatch for each row execute function public.sf_audit_change();
drop trigger if exists sf_audit_catalog on public.sf_studio_catalog;
create trigger sf_audit_catalog after insert or update or delete on public.sf_studio_catalog for each row execute function public.sf_audit_change();
create or replace function public.sf_studio_users(p_query text default '') returns table(id uuid,display_name text,role text,created_at timestamptz,visits bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return query select p.id,p.display_name,p.role,p.created_at,(select count(*) from public.sf_daily_visits v where v.user_id=p.id)
 from public.sf_profiles p where position(lower(left(coalesce(p_query,''),100)) in lower(p.display_name))>0 or p.id::text=coalesce(p_query,'')
 order by p.created_at desc limit 100;
end;$$;
create or replace function public.sf_studio_audit_list() returns table(id text,action text,target text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select a.id::text,a.action,a.target,a.created_at from public.sf_studio_audit a order by a.id desc limit 100;end;$$;
revoke all on function public.sf_catalog_save(uuid,text,text,text,text,text,text,text),public.sf_catalog_delete(uuid),public.sf_studio_users(text),public.sf_studio_audit_list() from public,anon,authenticated;
grant execute on function public.sf_catalog_save(uuid,text,text,text,text,text,text,text),public.sf_catalog_delete(uuid),public.sf_studio_users(text),public.sf_studio_audit_list() to authenticated;
commit;
