-- Run once in the SQL editor of the project's own Supabase instance.
-- The client is never permitted to assign roles or product prices.
begin;
create table if not exists public.sf_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (char_length(display_name) between 1 and 60),
 role text not null default 'citizen' check (role in ('citizen','creator')),
 created_at timestamptz not null default now()
);
alter table public.sf_profiles enable row level security;
revoke all on public.sf_profiles from public, anon, authenticated;
grant select on public.sf_profiles to authenticated;
grant all on public.sf_profiles to service_role;
drop policy if exists sf_profile_read_self on public.sf_profiles;
create policy sf_profile_read_self on public.sf_profiles for select to authenticated using ((select auth.uid())=id);
create or replace function public.sf_new_user() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin
 insert into public.sf_profiles(id,display_name,role)
 values (new.id,coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'),60),''),'Участник вселенной'),'citizen')
 on conflict(id) do nothing;
 return new;
 end;
 $$;
revoke all on function public.sf_new_user() from public,anon,authenticated;
drop trigger if exists sf_after_auth_signup on auth.users;
create trigger sf_after_auth_signup after insert on auth.users for each row execute function public.sf_new_user();
insert into public.sf_profiles(id,display_name,role)
 select id,coalesce(nullif(left(btrim(raw_user_meta_data->>'display_name'),60),''),'Участник вселенной'),'citizen'
 from auth.users on conflict(id) do nothing;

create table if not exists public.sf_products (
 id text primary key check (char_length(id) between 1 and 160),
 name text not null,
 price_kopecks bigint not null check (price_kopecks between 1 and 1000000000000),
 active boolean not null default true
);
alter table public.sf_products enable row level security;
revoke all on public.sf_products from public,anon,authenticated;
grant all on public.sf_products to service_role;

-- This is a server-side price quote, NOT a payment or order confirmation.
create or replace function public.sf_quote(product_id text)
 returns table(name text,original_kopecks bigint,final_kopecks bigint,discount_percent int)
 language plpgsql stable security definer set search_path='' as $$
 begin
 if auth.uid() is null or not exists(
  select 1 from public.sf_profiles p join auth.users u on u.id=p.id
  where p.id=auth.uid() and u.email_confirmed_at is not null
 ) then raise exception 'Verified account required' using errcode='42501'; end if;
 return query select p.name,p.price_kopecks,round(p.price_kopecks::numeric*0.90)::bigint,10
 from public.sf_products p where p.id=product_id and p.active;
 end;
 $$;
revoke all on function public.sf_quote(text) from public,anon,authenticated;
grant execute on function public.sf_quote(text) to authenticated;

create table if not exists public.sf_max_posts (
 id text primary key check(char_length(id) between 1 and 240),
 body text not null check(char_length(body)<=50000),
 published_at timestamptz not null,
 url text check(url is null or url like 'https://%')
);
alter table public.sf_max_posts enable row level security;
revoke all on public.sf_max_posts from public,anon,authenticated;
grant select on public.sf_max_posts to anon,authenticated;
grant all on public.sf_max_posts to service_role;
drop policy if exists sf_public_max_feed on public.sf_max_posts;
create policy sf_public_max_feed on public.sf_max_posts for select to anon,authenticated using (true);
create index if not exists sf_max_posts_date on public.sf_max_posts(published_at desc);

-- Publish only the latest public channel snapshot. Transactional replacement,
-- so readers never see an empty intermediate result.
create or replace function public.sf_replace_max_posts(posts jsonb) returns void
 language plpgsql security definer set search_path='' as $$
 begin
 if jsonb_typeof(posts) <> 'array' or jsonb_array_length(posts)>100 then
  raise exception 'Invalid feed';
 end if;
 delete from public.sf_max_posts;
 insert into public.sf_max_posts(id,body,published_at,url)
 select distinct on (r.id) r.id,r.body,r.published_at,r.url
 from jsonb_to_recordset(posts) as r(id text,body text,published_at timestamptz,url text)
 order by r.id,r.published_at desc;
 end;
 $$;
revoke all on function public.sf_replace_max_posts(jsonb) from public,anon,authenticated;
grant execute on function public.sf_replace_max_posts(jsonb) to service_role;
commit;
