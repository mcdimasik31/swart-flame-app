-- Apply after 017. Likes remain compatible with earlier builds.
begin;
create table if not exists public.sf_extra_reactions(
 post_id uuid not null references public.sf_studio_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 reaction text not null check(reaction in ('fire','applause','wow')),
 primary key(post_id,user_id)
);
alter table public.sf_extra_reactions enable row level security;
revoke all on public.sf_extra_reactions from public,anon,authenticated;
grant all on public.sf_extra_reactions to service_role;
alter table public.sf_comments add column if not exists parent_id uuid references public.sf_comments(id) on delete cascade;
create index if not exists sf_comments_parent on public.sf_comments(parent_id);
create or replace function public.sf_reactions_get(p_post uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('fire',count(*) filter(where r.reaction='fire'),'applause',count(*) filter(where r.reaction='applause'),'wow',count(*) filter(where r.reaction='wow'),'mine',max(r.reaction) filter(where r.user_id=auth.uid()))
 from public.sf_extra_reactions r where r.post_id=p_post and exists(select 1 from public.sf_studio_posts p where p.id=p_post and p.published_at<=now());
$$;
create or replace function public.sf_reaction_set(p_post uuid,p_reaction text) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_studio_posts where id=p_post and published_at<=now()) then raise exception 'Post unavailable' using errcode='42501';end if;
 if p_reaction is null then delete from public.sf_extra_reactions where post_id=p_post and user_id=uid;
 elsif p_reaction in ('fire','applause','wow') then insert into public.sf_extra_reactions values(p_post,uid,p_reaction) on conflict(post_id,user_id) do update set reaction=excluded.reaction;
 else raise exception 'Invalid reaction' using errcode='22023';end if;
end;$$;
-- One reply level. A reply is hidden when its parent is no longer approved.
create or replace function public.sf_comments_thread(p_post uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with roots as (
 select c.id,c.body,c.state,c.pinned,c.created_at,c.user_id,c.parent_id
 from public.sf_comments c join public.sf_studio_posts s on s.id=c.post_id
 where c.post_id=p_post and c.parent_id is null and s.published_at<=now()
 and (c.state='approved' or c.user_id=auth.uid())
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=auth.uid() and b.target=c.user_id) or (b.blocker=c.user_id and b.target=auth.uid()))
 order by c.pinned desc,c.created_at desc,c.id limit 50
 ), rows as (
 select * from roots
 union all
 select child.id,child.body,child.state,child.pinned,child.created_at,child.user_id,child.parent_id from roots root
 cross join lateral (select c.* from public.sf_comments c where c.parent_id=root.id and c.post_id=p_post and root.state='approved'
 and (c.state='approved' or c.user_id=auth.uid())
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=auth.uid() and b.target=c.user_id) or (b.blocker=c.user_id and b.target=auth.uid()))
 order by c.created_at,c.id limit 20) child
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'display_name',p.display_name,'body',r.body,'state',r.state,'pinned',r.pinned,'created_at',r.created_at,'own',coalesce(r.user_id=auth.uid(),false),'creator',p.role='creator','parent_id',r.parent_id) order by r.pinned desc,r.created_at desc,r.id),'[]'::jsonb)
 from rows r join public.sf_profiles p on p.id=r.user_id;
$$;
-- Older clients see root comments only.
create or replace function public.sf_comments_list(p_post uuid) returns table(id uuid,display_name text,body text,state text,pinned boolean,created_at timestamptz,own boolean,creator boolean)
language sql stable security definer set search_path='' as $$
 select c.id,p.display_name,c.body,c.state,c.pinned,c.created_at,c.user_id=auth.uid() and auth.uid() is not null,p.role='creator'
 from public.sf_comments c join public.sf_profiles p on p.id=c.user_id join public.sf_studio_posts s on s.id=c.post_id
 where c.post_id=p_post and c.parent_id is null and s.published_at<=now() and (c.state='approved' or c.user_id=auth.uid())
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=auth.uid() and b.target=c.user_id) or (b.blocker=c.user_id and b.target=auth.uid()))
 order by c.pinned desc,c.created_at desc limit 100;
$$;
create or replace function public.sf_comment_submit_v2(p_post uuid,p_body text,p_parent uuid) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 perform pg_advisory_xact_lock(hashtextextended('sf-comment:'||uid::text,0));
 if not exists(select 1 from public.sf_studio_posts where id=p_post and published_at<=now()) then raise exception 'Post unavailable';end if;
 if p_parent is not null and not exists(select 1 from public.sf_comments c where c.id=p_parent and c.post_id=p_post and c.parent_id is null and c.state='approved'
 and not exists(select 1 from public.sf_social_blocks b where (b.blocker=uid and b.target=c.user_id) or (b.blocker=c.user_id and b.target=uid))) then raise exception 'Reply unavailable' using errcode='42501';end if;
 if exists(select 1 from public.sf_comments where user_id=uid and created_at>now()-interval '15 seconds') or (select count(*) from public.sf_comments where user_id=uid and created_at>now()-interval '1 day')>=30 then raise exception 'Comment cooldown' using errcode='PT429';end if;
 insert into public.sf_comments(post_id,user_id,body,parent_id) values(p_post,uid,btrim(p_body),p_parent);
end;$$;
create or replace function public.sf_comment_submit(p_post uuid,p_body text) returns void language plpgsql security definer set search_path='' as $$
begin perform public.sf_comment_submit_v2(p_post,p_body,null);end;$$;
create or replace function public.sf_comment_queue_v2() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return (select coalesce(jsonb_agg(to_jsonb(r) order by (r.state='pending') desc,r.reports desc,r.created_at desc),'[]'::jsonb) from (
 select c.id,s.title as post_title,p.display_name,c.body,c.state,c.pinned,c.created_at,c.parent_id,
 (select count(*) from public.sf_comment_reports r where r.comment_id=c.id) as reports
 from public.sf_comments c join public.sf_profiles p on p.id=c.user_id join public.sf_studio_posts s on s.id=c.post_id
 order by (c.state='pending') desc,reports desc,c.created_at desc limit 100) r);
end;$$;
revoke all on function public.sf_reactions_get(uuid),public.sf_reaction_set(uuid,text),public.sf_comments_thread(uuid),public.sf_comment_submit_v2(uuid,text,uuid),public.sf_comment_queue_v2() from public,anon,authenticated;
grant execute on function public.sf_reactions_get(uuid),public.sf_comments_thread(uuid) to anon,authenticated;
grant execute on function public.sf_reaction_set(uuid,text),public.sf_comment_submit_v2(uuid,text,uuid),public.sf_comment_queue_v2() to authenticated;
notify pgrst,'reload schema';
commit;
