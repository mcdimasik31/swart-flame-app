begin;
alter table public.sf_comments alter column state set default 'approved';
create or replace function public.sf_comment_submit_v2(p_post uuid,p_body text,p_parent uuid) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(hashtextextended('sf-comment:'||uid::text,0));
 if not exists(select 1 from public.sf_studio_posts where id=p_post and published_at<=now()) then raise exception 'Post unavailable';end if;
 if p_parent is not null and not exists(select 1 from public.sf_comments c where c.id=p_parent and c.post_id=p_post and c.parent_id is null and c.state='approved'
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=uid and b.target=c.user_id) or (b.blocker=c.user_id and b.target=uid))) then raise exception 'Reply unavailable' using errcode='42501';end if;
 if exists(select 1 from public.sf_comments where user_id=uid and created_at>now()-interval '15 seconds') or (select count(*) from public.sf_comments where user_id=uid and created_at>now()-interval '1 day')>=30 then raise exception 'Comment cooldown' using errcode='PT429';end if;
 insert into public.sf_comments(post_id,user_id,body,parent_id,state) values(p_post,uid,btrim(p_body),p_parent,'approved');
end;$$;
create or replace function public.sf_comment_submit(p_post uuid,p_body text) returns void language plpgsql security definer set search_path='' as $$
begin perform public.sf_comment_submit_v2(p_post,p_body,null);end;$$;

create or replace function public.sf_name_immutable() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.display_name is distinct from old.display_name then raise exception 'Registered name is immutable' using errcode='42501';end if;
 return new;
end;$$;
drop trigger if exists sf_name_immutable on public.sf_profiles;
create trigger sf_name_immutable before update of display_name on public.sf_profiles for each row execute function public.sf_name_immutable();
create or replace function public.sf_profile_rename(p_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_verified();
 raise exception 'Registered name is immutable' using errcode='42501';
end;$$;
create or replace function public.sf_comment_delete_admin(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 delete from public.sf_comments where id=p_id;
 if not found then raise exception 'Comment unavailable';end if;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'sf_comments:DELETE',p_id::text);
end;$$;
create table if not exists public.sf_hidden_feed(
 item_id text primary key check(char_length(item_id) between 1 and 300 and (item_id like 'max:%' or item_id like 'local:%')),
 created_at timestamptz not null default now()
);
alter table public.sf_hidden_feed enable row level security;
revoke all on public.sf_hidden_feed from public,anon,authenticated;
grant all on public.sf_hidden_feed to service_role;
create or replace function public.sf_hidden_feed_list() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(item_id order by item_id),'[]'::jsonb) from public.sf_hidden_feed;
$$;
create or replace function public.sf_hidden_feed_set(p_id text,p_hidden boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 if p_id is null or char_length(p_id) not between 1 and 300 or not (p_id like 'max:%' or p_id like 'local:%') or p_hidden is null then raise exception 'Invalid feed item';end if;
 if p_hidden then insert into public.sf_hidden_feed(item_id) values(p_id) on conflict do nothing;
 else delete from public.sf_hidden_feed where item_id=p_id;end if;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),case when p_hidden then 'sf_hidden_feed:INSERT' else 'sf_hidden_feed:DELETE' end,p_id);
end;$$;
revoke all on function public.sf_name_immutable(),public.sf_profile_rename(text),public.sf_comment_delete_admin(uuid),public.sf_hidden_feed_list(),public.sf_hidden_feed_set(text,boolean) from public,anon,authenticated;
grant execute on function public.sf_comment_delete_admin(uuid),public.sf_hidden_feed_set(text,boolean) to authenticated;
grant execute on function public.sf_hidden_feed_list() to anon,authenticated;
create table if not exists public.sf_author_override(
 singleton boolean primary key default true check(singleton), name text not null check(char_length(btrim(name)) between 1 and 120),
 bio text not null check(char_length(bio)<=10000), photo text not null check(char_length(photo)<=2000 and (photo='' or photo like 'https://%')),
 links jsonb not null check(jsonb_typeof(links)='array' and jsonb_array_length(links)<=30)
);
alter table public.sf_author_override enable row level security;
revoke all on public.sf_author_override from public,anon,authenticated;
grant all on public.sf_author_override to service_role;
create or replace function public.sf_author_get() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('name',name,'bioRu',bio,'photo',photo,'links',links) from public.sf_author_override where singleton;
$$;
create or replace function public.sf_author_save(p_name text,p_bio text,p_photo text,p_links jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 if p_links is null or jsonb_typeof(p_links)<>'array' then raise exception 'Invalid links';end if;
 if jsonb_array_length(p_links)>30 or exists(select 1 from jsonb_array_elements(p_links) x where coalesce(jsonb_typeof(x->'label'),'')<>'string' or coalesce(jsonb_typeof(x->'url'),'')<>'string' or char_length(btrim(x->>'label')) not between 1 and 120 or char_length(x->>'url')>2000 or x->>'url' not like 'https://%') then raise exception 'Invalid links';end if;
 insert into public.sf_author_override(singleton,name,bio,photo,links) values(true,btrim(p_name),p_bio,p_photo,p_links)
 on conflict(singleton) do update set name=excluded.name,bio=excluded.bio,photo=excluded.photo,links=excluded.links;
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'sf_author_override:UPDATE','author');
end;$$;
revoke all on function public.sf_author_get(),public.sf_author_save(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.sf_author_get() to anon,authenticated;
grant execute on function public.sf_author_save(text,text,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
