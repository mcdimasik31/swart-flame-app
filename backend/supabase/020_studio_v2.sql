-- Apply after 001–019. No account, post or existing notification is deleted.
begin;
-- Public publication media, write access only for verified creators.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('sf-post-images','sf-post-images',true,6291456,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists sf_post_image_creator_insert on storage.objects;
create policy sf_post_image_creator_insert on storage.objects for insert to authenticated with check(
 bucket_id='sf-post-images' and public.sf_is_creator() and name ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$');
-- Use unique immutable object names. No client-side delete of published media.
-- Owner is fixed independently of the assignable role. If there is not exactly one
-- existing verified creator, the database owner must explicitly choose the owner.
create table if not exists public.sf_studio_owner(
 singleton boolean primary key default true check(singleton), user_id uuid not null unique references auth.users(id) on delete restrict
);
alter table public.sf_studio_owner enable row level security;
revoke all on public.sf_studio_owner from public,anon,authenticated;
grant all on public.sf_studio_owner to service_role;
insert into public.sf_studio_owner(singleton,user_id)
select true,min(p.id::text)::uuid from public.sf_profiles p join auth.users u on u.id=p.id
where p.role='creator' and u.email_confirmed_at is not null having count(*)=1
on conflict(singleton) do nothing;
create or replace function public.sf_is_studio_owner() returns boolean
language sql stable security definer set search_path='' as $$
 select public.sf_is_creator() and exists(select 1 from public.sf_studio_owner where user_id=auth.uid());
$$;
revoke all on function public.sf_is_studio_owner() from public,anon,authenticated;
grant execute on function public.sf_is_studio_owner() to authenticated;

-- Admin corrections are immutable ledger entries, never rewriting earned history.
alter table public.sf_xp_ledger drop constraint if exists sf_xp_ledger_xp_check;
alter table public.sf_xp_ledger drop constraint if exists sf_xp_ledger_sparks_check;
alter table public.sf_xp_ledger add constraint sf_xp_ledger_xp_check check(xp>=0 or kind='admin_adjustment');
alter table public.sf_xp_ledger add constraint sf_xp_ledger_sparks_check check(sparks>=0 or kind='admin_adjustment');
create table if not exists public.sf_member_admin_audit(
 request_id uuid primary key, actor uuid references auth.users(id) on delete set null,
 target uuid not null, reason text not null, before_state jsonb not null, after_state jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.sf_member_admin_audit enable row level security;
revoke all on public.sf_member_admin_audit from public,anon,authenticated;
grant all on public.sf_member_admin_audit to service_role;

create or replace function public.sf_studio_member(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform public.sf_require_creator();
 if not exists(select 1 from public.sf_profiles where id=p_id) then raise exception 'Member not found';end if;
 perform public.sf_sync_progress(p_id);
 select jsonb_build_object('id',p.id,'display_name',p.display_name,'role',p.role,'avatar',p.avatar,
 'created_at',p.created_at,'verified',u.email_confirmed_at is not null,
 'xp',(select coalesce(sum(xp),0) from public.sf_xp_ledger where user_id=p.id),
 'balance',(select coalesce(sum(sparks),0) from public.sf_xp_ledger where user_id=p.id)-(select coalesce(sum(cost),0) from public.sf_reward_claims where user_id=p.id),
 'is_owner',exists(select 1 from public.sf_studio_owner where user_id=p.id),
 'can_edit',p.id<>auth.uid() and not exists(select 1 from public.sf_studio_owner where user_id=p.id) and (p.role='citizen' or public.sf_is_studio_owner()),
 'can_assign_role',public.sf_is_studio_owner() and p.id<>auth.uid() and not exists(select 1 from public.sf_studio_owner where user_id=p.id))
 into result from public.sf_profiles p join auth.users u on u.id=p.id where p.id=p_id;
 return result;
end;$$;

create or replace function public.sf_studio_member_save(p_id uuid,p_name text,p_role text,p_avatar text,p_xp bigint,p_balance bigint,p_expected_xp bigint,p_expected_balance bigint,p_reason text,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare before_state jsonb; after_state jsonb; old_role text; old_xp bigint; old_balance bigint;
begin
 perform public.sf_require_creator();
 perform pg_advisory_xact_lock(74005120);
 if p_request is null then raise exception 'Request ID required';end if;
 if exists(select 1 from public.sf_member_admin_audit where request_id=p_request and actor=auth.uid() and target=p_id) then return public.sf_studio_member(p_id);end if;
 if p_id is null or p_id=auth.uid() or exists(select 1 from public.sf_studio_owner where user_id=p_id) then raise exception 'Protected account' using errcode='42501';end if;
 select role into old_role from public.sf_profiles where id=p_id for update;
 if not found then raise exception 'Member not found';end if;
 if (old_role='creator' or p_role is distinct from old_role) and not public.sf_is_studio_owner() then raise exception 'Owner access required' using errcode='42501';end if;
 if p_role is null or p_role not in ('citizen','creator') or p_avatar is null or p_avatar not in ('flame','shield','star','crown','book','music') or
 p_name is null or char_length(btrim(p_name)) not between 1 and 60 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 or
 p_xp is null or p_balance is null or p_xp not between 0 and 1000000000 or p_balance not between 0 and 1000000000 then raise exception 'Invalid member data' using errcode='22023';end if;
 if p_role='creator' and not exists(select 1 from auth.users where id=p_id and email_confirmed_at is not null) then raise exception 'Verified account required';end if;
 before_state:=public.sf_studio_member(p_id);
 old_xp:=(before_state->>'xp')::bigint; old_balance:=(before_state->>'balance')::bigint;
 if old_xp is distinct from p_expected_xp or old_balance is distinct from p_expected_balance then raise exception 'Member balance changed; refresh first' using errcode='40001';end if;
 update public.sf_profiles set display_name=btrim(p_name),role=p_role,avatar=p_avatar where id=p_id;
 if p_xp<>old_xp or p_balance<>old_balance then
  insert into public.sf_xp_ledger(user_id,event_key,kind,xp,sparks)
  values(p_id,'admin:'||p_request::text,'admin_adjustment',(p_xp-old_xp)::int,(p_balance-old_balance)::int);
 end if;
 after_state:=public.sf_studio_member(p_id);
 insert into public.sf_member_admin_audit(request_id,actor,target,reason,before_state,after_state)
 values(p_request,auth.uid(),p_id,btrim(p_reason),before_state,after_state);
 insert into public.sf_studio_audit(actor,action,target) values(auth.uid(),'sf_members:UPDATE',p_id::text);
 return after_state;
end;$$;
revoke all on function public.sf_studio_member(uuid),public.sf_studio_member_save(uuid,text,text,text,bigint,bigint,bigint,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.sf_studio_member(uuid),public.sf_studio_member_save(uuid,text,text,text,bigint,bigint,bigint,bigint,text,uuid) to authenticated;

-- Category preferences apply to new studio campaigns; account notices are mandatory.
alter table public.sf_notification_preferences add column if not exists muted_kinds text[] not null default '{}';
create or replace function public.sf_notice_categories() returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(coalesce((select muted_kinds from public.sf_notification_preferences where user_id=auth.uid()),'{}'::text[]));
$$;
create or replace function public.sf_notice_set_category(p_kind text,p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Login required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('news','promotion','giveaway','tournament','book','reminder') or p_enabled is null then raise exception 'Invalid category';end if;
 insert into public.sf_notification_preferences(user_id,muted_kinds) values(auth.uid(),case when p_enabled then '{}'::text[] else array[p_kind] end)
 on conflict(user_id) do update set muted_kinds=case when p_enabled then array_remove(sf_notification_preferences.muted_kinds,p_kind) else array_append(array_remove(sf_notification_preferences.muted_kinds,p_kind),p_kind) end;
end;$$;
revoke all on function public.sf_notice_categories(),public.sf_notice_set_category(text,boolean) from public,anon,authenticated;
grant execute on function public.sf_notice_categories(),public.sf_notice_set_category(text,boolean) to authenticated;

create table if not exists public.sf_notice_campaigns(
 id uuid primary key, creator_id uuid not null references auth.users(id) on delete cascade,
 audience text not null check(audience in ('self','all','user')), target_id uuid references auth.users(id) on delete set null,
 kind text not null check(kind in ('news','promotion','giveaway','tournament','book','reminder','account')),
 title text not null check(char_length(title) between 1 and 200), body text not null check(char_length(body) between 1 and 4000),
 post_id uuid references public.sf_studio_posts(id) on delete set null, scheduled_for timestamptz not null,
 state text not null default 'pending' check(state in ('pending','queued','cancelled')),
 recipients int not null default 0, created_at timestamptz not null default now()
);
alter table public.sf_notice_campaigns enable row level security;
revoke all on public.sf_notice_campaigns from public,anon,authenticated;
grant all on public.sf_notice_campaigns to service_role;
alter table public.sf_notices add column if not exists campaign_id uuid references public.sf_notice_campaigns(id) on delete set null;
alter table public.sf_notices add column if not exists provider_accepted_at timestamptz;
create index if not exists sf_notice_campaign on public.sf_notices(campaign_id);
create index if not exists sf_notice_campaign_due on public.sf_notice_campaigns(scheduled_for) where state='pending';

create or replace function public.sf_materialize_campaign(p_id uuid) returns int
language plpgsql security definer set search_path='' as $$
declare c public.sf_notice_campaigns%rowtype; n int;
begin
 select * into c from public.sf_notice_campaigns where id=p_id for update;
 if not found then return 0;end if;
 if c.state<>'pending' or c.scheduled_for>now() then return c.recipients;end if;
 -- A revoked creator's future campaigns cannot be executed.
 if not exists(select 1 from public.sf_profiles p join auth.users u on u.id=p.id where p.id=c.creator_id and p.role='creator' and u.email_confirmed_at is not null) then
  update public.sf_notice_campaigns set state='cancelled' where id=c.id;return 0;
 end if;
 insert into public.sf_notices(user_id,kind,title,body,campaign_id)
 select p.id,c.kind,c.title,c.body,c.id from public.sf_profiles p join auth.users u on u.id=p.id
 left join public.sf_notification_preferences pref on pref.user_id=p.id
 where u.email_confirmed_at is not null
 and (c.audience='all' or (c.audience='self' and p.id=c.creator_id) or (c.audience='user' and p.id=c.target_id))
 and (c.kind='account' or not (c.kind=any(coalesce(pref.muted_kinds,'{}'::text[]))) or c.audience='self')
 order by p.id limit 5001;
 get diagnostics n=row_count;
 if n>5000 then raise exception 'Audience exceeds safe dispatch limit';end if;
 update public.sf_notice_campaigns set state='queued',recipients=n where id=c.id;
 return n;
end;$$;
revoke all on function public.sf_materialize_campaign(uuid) from public,anon,authenticated,service_role;
create or replace function public.sf_studio_notify_v3(p_audience text,p_kind text,p_title text,p_body text,p_target uuid,p_request uuid,p_schedule timestamptz,p_post uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); c public.sf_notice_campaigns%rowtype; last_send timestamptz; remaining int; n int:=0; due timestamptz:=coalesce(p_schedule,now());
begin
 perform public.sf_require_creator();
 if p_audience is null or p_audience not in ('self','all','user') or p_kind is null or p_kind not in ('news','promotion','giveaway','tournament','book','reminder','account') or
 p_title is null or char_length(btrim(p_title)) not between 1 and 200 or p_body is null or char_length(btrim(p_body)) not between 1 and 4000 or
 p_request is null or (p_audience='user' and p_target is null) or due>now()+interval '90 days' or (p_schedule is not null and due<now()-interval '1 minute') then raise exception 'Invalid campaign';end if;
 if p_post is not null and not exists(select 1 from public.sf_studio_posts where id=p_post and published_at<=now()) then raise exception 'Published post required';end if;
 perform pg_advisory_xact_lock(74005102);
 select * into c from public.sf_notice_campaigns where id=p_request and creator_id=uid;
 if found then return jsonb_build_object('recipients',c.recipients,'scheduled',c.state='pending','duplicate',true);end if;
 select max(created_at) into last_send from (
 select created_at from public.sf_studio_dispatch where (p_audience='self' and creator_id=uid and audience='self') or (p_audience<>'self' and audience in ('all','user'))
 union all select created_at from public.sf_notice_campaigns where (p_audience='self' and creator_id=uid and audience='self') or (p_audience<>'self' and audience in ('all','user'))
 ) s;
 remaining:=greatest(0,ceil(extract(epoch from (last_send+case when p_audience='self' then interval '10 seconds' else interval '60 seconds' end-now())))::int);
 if remaining>0 then return jsonb_build_object('recipients',0,'retry_after',remaining);end if;
 if (select count(*) from public.sf_notice_campaigns where state='pending' and creator_id=uid)>=100 then raise exception 'Too many scheduled campaigns';end if;
 if p_audience='user' and not exists(select 1 from public.sf_profiles p join auth.users u on u.id=p.id where p.id=p_target and u.email_confirmed_at is not null) then raise exception 'No verified recipient';end if;
 insert into public.sf_notice_campaigns(id,creator_id,audience,target_id,kind,title,body,post_id,scheduled_for)
 values(p_request,uid,p_audience,case when p_audience='user' then p_target else null end,p_kind,btrim(p_title),btrim(p_body),p_post,due);
 if due<=now() then n:=public.sf_materialize_campaign(p_request);end if;
 insert into public.sf_studio_dispatch(creator_id,audience,recipients,request_id) values(uid,p_audience,n,p_request);
 return jsonb_build_object('recipients',n,'scheduled',due>now());
end;$$;
create or replace function public.sf_materialize_due_campaigns() returns int
language plpgsql security definer set search_path='' as $$
declare c record; n int:=0;
begin
 for c in select id from public.sf_notice_campaigns where state='pending' and scheduled_for<=now() order by scheduled_for limit 20 for update skip locked loop
  begin
   perform public.sf_materialize_campaign(c.id);n:=n+1;
  exception when others then
   -- Fail closed for oversize or invalid campaigns, never send a partial broadcast.
   update public.sf_notice_campaigns set state='cancelled' where id=c.id;
  end;
 end loop;
 return n;
end;$$;
create or replace function public.sf_studio_cancel_campaign(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 update public.sf_notice_campaigns set state='cancelled' where id=p_id and state='pending';
 if not found then raise exception 'Campaign is no longer pending';end if;
end;$$;
create or replace function public.sf_studio_campaign_history() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
 select c.id,c.title,c.audience,c.kind,c.created_at,c.scheduled_for,c.state,c.recipients,
 count(n.id) filter(where n.push_state='queued') as waiting,
 count(n.id) filter(where n.push_state='sent') as accepted,
 count(n.id) filter(where n.provider_accepted_at is not null) as provider_accepted,
 count(n.id) filter(where n.push_state='failed') as failed,
 count(n.id) filter(where n.read_at is not null and n.dismissed_at is null) as read,
 count(n.id) filter(where n.email_sent_at is not null) as emailed
 from (select * from public.sf_notice_campaigns order by created_at desc limit 100) c
 left join public.sf_notices n on n.campaign_id=c.id group by c.id,c.title,c.audience,c.kind,c.created_at,c.scheduled_for,c.state,c.recipients
 ) x),'[]'::jsonb);
end;$$;
-- Public post links can only be resolved through a notice belonging to the caller.
create or replace function public.sf_notice_target(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'title',p.title,'body',p.body,'image',p.image)
 from public.sf_notices n join public.sf_notice_campaigns c on c.id=n.campaign_id
 join public.sf_studio_posts p on p.id=c.post_id
 where n.id=p_id and n.user_id=auth.uid() and n.dismissed_at is null and p.published_at<=now()
 and (p.story_until is null or p.story_until>now());
$$;
create or replace function public.sf_delivery_batch_v3(p_limit int default 100) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(n)||jsonb_build_object('sound_version',coalesce(d.sound_version,1),
 'public_post_title',p.title,'public_post_body',left(p.body,160),'public_post_image',p.image) order by n.created_at),'[]'::jsonb)
 from public.sf_delivery_batch(p_limit) n
 join public.sf_notices sn on sn.id=n.id
 left join public.sf_devices d on d.token=n.device_token
 left join public.sf_notice_campaigns c on c.id=sn.campaign_id
 left join public.sf_studio_posts p on p.id=c.post_id and p.published_at<=now() and (p.story_until is null or p.story_until>now());
$$;
revoke all on function public.sf_studio_notify_v3(text,text,text,text,uuid,uuid,timestamptz,uuid),public.sf_studio_cancel_campaign(uuid),public.sf_studio_campaign_history(),public.sf_notice_target(uuid),public.sf_materialize_due_campaigns(),public.sf_delivery_batch_v3(int) from public,anon,authenticated;
grant execute on function public.sf_studio_notify_v3(text,text,text,text,uuid,uuid,timestamptz,uuid),public.sf_studio_cancel_campaign(uuid),public.sf_studio_campaign_history(),public.sf_notice_target(uuid) to authenticated;
grant execute on function public.sf_materialize_due_campaigns(),public.sf_delivery_batch_v3(int) to service_role;
notify pgrst,'reload schema';
commit;
