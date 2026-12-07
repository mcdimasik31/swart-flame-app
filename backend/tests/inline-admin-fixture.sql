-- Only for the isolated CI database, after evolution-integration.sql.
create table public.sf_studio_posts(id uuid primary key,published_at timestamptz not null default now());
create table public.sf_comments(id uuid primary key default gen_random_uuid(),post_id uuid references public.sf_studio_posts(id) on delete cascade,user_id uuid references auth.users(id),body text not null,state text not null default 'pending',pinned boolean not null default false,created_at timestamptz not null default now(),parent_id uuid references public.sf_comments(id) on delete cascade);
insert into public.sf_studio_posts(id) values('20000000-0000-0000-0000-000000000001');
-- emulate the pre-existing grants, which CREATE OR REPLACE preserves
create function public.sf_comment_submit_v2(p_post uuid,p_body text,p_parent uuid) returns void language plpgsql as $$begin null;end;$$;
create function public.sf_comment_submit(p_post uuid,p_body text) returns void language plpgsql as $$begin null;end;$$;
create function public.sf_profile_rename(p_name text) returns void language plpgsql as $$begin null;end;$$;
