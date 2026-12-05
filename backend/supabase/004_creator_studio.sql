-- Run after 001, 002, 003. No existing accounts or content are removed.
begin;
create or replace function public.sf_is_creator() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.sf_profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and p.role='creator' and u.email_confirmed_at is not null);
$$;
revoke all on function public.sf_is_creator() from public,anon,authenticated;
grant execute on function public.sf_is_creator() to authenticated;
create or replace function public.sf_require_creator() returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.sf_is_creator() then raise exception 'Creator access required' using errcode='42501';end if;
end;$$;
revoke all on function public.sf_require_creator() from public,anon,authenticated;

alter table public.sf_profiles add column if not exists avatar text not null default 'flame'
 check(avatar in ('flame','shield','star','crown','book','music'));
grant select on public.sf_profiles to authenticated;
create or replace function public.sf_set_avatar(p_avatar text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null) then
 raise exception 'Verified account required' using errcode='42501';end if;
 if p_avatar is null or p_avatar not in ('flame','shield','star','crown','book','music') then raise exception 'Invalid avatar' using errcode='22023';end if;
 update public.sf_profiles set avatar=p_avatar where id=auth.uid();
end;$$;
create or replace function public.sf_profile_details() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('avatar',p.avatar,'created_at',p.created_at,'visits',(select count(*) from public.sf_daily_visits v where v.user_id=p.id),'email_verified',u.email_confirmed_at is not null)
 from public.sf_profiles p join auth.users u on u.id=p.id where p.id=auth.uid();
$$;
revoke all on function public.sf_set_avatar(text),public.sf_profile_details() from public,anon,authenticated;
grant execute on function public.sf_set_avatar(text),public.sf_profile_details() to authenticated;

create table if not exists public.sf_studio_posts(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('news','promotion','giveaway','tournament','event','book')),
 title text not null check(char_length(title) between 1 and 200),
 body text not null check(char_length(body) between 1 and 10000),
 image text not null default '' check(char_length(image)<=2000 and (image='' or image like 'https://%')),
 published_at timestamptz not null default now()
);
alter table public.sf_studio_posts enable row level security;
revoke all on public.sf_studio_posts from public,anon,authenticated;
grant select on public.sf_studio_posts to anon,authenticated;
grant all on public.sf_studio_posts to service_role;
drop policy if exists sf_studio_posts_public on public.sf_studio_posts;
create policy sf_studio_posts_public on public.sf_studio_posts for select to anon,authenticated using(true);
create or replace function public.sf_studio_save_post(p_id uuid,p_kind text,p_title text,p_body text,p_image text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform public.sf_require_creator();
 if p_id is null then
 insert into public.sf_studio_posts(kind,title,body,image) values(p_kind,btrim(p_title),btrim(p_body),coalesce(p_image,'')) returning id into result;
 else
 update public.sf_studio_posts set kind=p_kind,title=btrim(p_title),body=btrim(p_body),image=coalesce(p_image,'') where id=p_id returning id into result;
 if result is null then raise exception 'Post not found';end if;
 end if;
 return result;
end;$$;
create or replace function public.sf_studio_delete_post(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();delete from public.sf_studio_posts where id=p_id;end;$$;
create or replace function public.sf_studio_reward(p_month date,p_reward text) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 if p_month is null or extract(day from p_month)<>1 or p_month<date_trunc('month',now() at time zone 'Europe/Moscow')::date then raise exception 'Invalid reward month' using errcode='22023';end if;
 insert into public.sf_monthly_rewards(month_start,reward) values(p_month,btrim(p_reward))
 on conflict(month_start) do update set reward=excluded.reward;
end;$$;
-- Storage data is changed exclusively through the Storage API, never direct SQL writes.
drop policy if exists sf_banner_creator_insert on storage.objects;
create policy sf_banner_creator_insert on storage.objects for insert to authenticated with check(
 bucket_id='sf-banners' and name !~ '/' and name ~* '\.(jpg|jpeg|png|webp)$' and public.sf_is_creator());
drop policy if exists sf_banner_creator_select on storage.objects;
create policy sf_banner_creator_select on storage.objects for select to authenticated using(bucket_id='sf-banners' and public.sf_is_creator());
drop policy if exists sf_banner_creator_delete on storage.objects;
create policy sf_banner_creator_delete on storage.objects for delete to authenticated using(bucket_id='sf-banners' and public.sf_is_creator());

create table if not exists public.sf_studio_dispatch(
 id uuid primary key default gen_random_uuid(),
 creator_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 audience text not null check(audience in ('self','all')),
 recipients int not null check(recipients>=0)
);
alter table public.sf_studio_dispatch enable row level security;
revoke all on public.sf_studio_dispatch from public,anon,authenticated;
grant all on public.sf_studio_dispatch to service_role;
create or replace function public.sf_studio_notify(p_audience text,p_kind text,p_title text,p_body text) returns int
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 perform public.sf_require_creator();
 if p_audience is null or p_audience not in ('self','all') or p_kind is null or p_kind not in ('news','promotion','giveaway','tournament','book','reminder','account') then raise exception 'Invalid notification' using errcode='22023';end if;
 if p_title is null or char_length(btrim(p_title)) not between 1 and 200 or p_body is null or char_length(btrim(p_body)) not between 1 and 4000 then raise exception 'Invalid notification text' using errcode='22023';end if;
 perform pg_advisory_xact_lock(74005102);
 if exists(select 1 from public.sf_studio_dispatch where created_at>now()-interval '60 seconds') then raise exception 'Wait 60 seconds before sending another notification' using errcode='22023';end if;
 select count(*) into n from public.sf_profiles p join auth.users u on u.id=p.id where u.email_confirmed_at is not null and (p_audience='all' or p.id=auth.uid());
 if n>5000 then raise exception 'Audience exceeds safe dispatch limit';end if;
 insert into public.sf_notices(user_id,kind,title,body)
 select p.id,p_kind,btrim(p_title),btrim(p_body) from public.sf_profiles p join auth.users u on u.id=p.id
 where u.email_confirmed_at is not null and (p_audience='all' or p.id=auth.uid());
 get diagnostics n=row_count;
 insert into public.sf_studio_dispatch(creator_id,audience,recipients) values(auth.uid(),p_audience,n);
 return n;
end;$$;
create or replace function public.sf_studio_overview() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return jsonb_build_object('users',(select count(*) from public.sf_profiles),'posts',(select count(*) from public.sf_studio_posts),
 'banners',(select count(*) from storage.objects where bucket_id='sf-banners' and name !~ '/'),
 'visits_today',(select count(*) from public.sf_daily_visits where visit_date=(now() at time zone 'Europe/Moscow')::date),
 'reward',(select reward from public.sf_monthly_rewards where month_start=date_trunc('month',now() at time zone 'Europe/Moscow')::date));
end;$$;
revoke all on function public.sf_studio_save_post(uuid,text,text,text,text),public.sf_studio_delete_post(uuid),public.sf_studio_reward(date,text),public.sf_studio_notify(text,text,text,text),public.sf_studio_overview() from public,anon,authenticated;
grant execute on function public.sf_studio_save_post(uuid,text,text,text,text),public.sf_studio_delete_post(uuid),public.sf_studio_reward(date,text),public.sf_studio_notify(text,text,text,text),public.sf_studio_overview() to authenticated;
commit;
