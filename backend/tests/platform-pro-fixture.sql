-- Only for disposable PostgreSQL in CI.
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
create table public.sf_studio_owner(singleton boolean primary key,user_id uuid not null);
insert into public.sf_studio_owner values(true,'00000000-0000-0000-0000-000000000001');
alter table public.sf_studio_posts alter column id set default gen_random_uuid();
alter table public.sf_studio_posts add column kind text not null default 'news',add column title text not null default 'Test',add column body text not null default 'Test',add column image text not null default '',add column pinned boolean not null default false,add column event_at timestamptz,add column story_until timestamptz;
create table public.sf_notification_preferences(user_id uuid primary key,muted_kinds text[] not null default '{}');
create table public.sf_notices(id uuid primary key default gen_random_uuid(),user_id uuid not null,kind text not null,title text not null,body text not null,created_at timestamptz default now());
update public.sf_social_preferences set discoverable=true;
delete from public.sf_social_blocks;
update public.sf_evo_messages set created_at=now()-interval '2 days';
delete from public.sf_friends;
insert into public.sf_friends values('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003',true);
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
