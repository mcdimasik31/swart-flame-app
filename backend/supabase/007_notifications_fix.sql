-- Apply after 001–005 (006 not required for this fix). Preserves existing notices.
begin;
alter table public.sf_studio_dispatch drop constraint if exists sf_studio_dispatch_audience_check;
alter table public.sf_studio_dispatch add constraint sf_studio_dispatch_audience_check check(audience in ('self','all','user'));
alter table public.sf_studio_dispatch add column if not exists request_id uuid;
create unique index if not exists sf_dispatch_request on public.sf_studio_dispatch(creator_id,request_id) where request_id is not null;
create index if not exists sf_dispatch_scope on public.sf_studio_dispatch(audience,created_at desc);
create or replace function public.sf_studio_notify_v2(p_audience text,p_kind text,p_title text,p_body text,p_target uuid,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); n int; remaining int; scope text; last_send timestamptz;
begin
 perform public.sf_require_creator();
 if p_audience is null or p_audience not in ('self','all','user') or p_kind is null or p_kind not in ('news','promotion','giveaway','tournament','book','reminder','account') then raise exception 'Invalid notification kind or audience' using errcode='22023';end if;
 if p_title is null or char_length(btrim(p_title)) not between 1 and 200 or p_body is null or char_length(btrim(p_body)) not between 1 and 4000 then raise exception 'Invalid notification text' using errcode='22023';end if;
 if p_audience='user' and p_target is null then raise exception 'Recipient required' using errcode='22023';end if;
 if p_request is null then raise exception 'Request ID required' using errcode='22023';end if;
 -- Serialize sends; test cooldown is independent of broadcast cooldown.
 perform pg_advisory_xact_lock(74005102);
 select recipients into n from public.sf_studio_dispatch where creator_id=uid and request_id=p_request;
 if found then return jsonb_build_object('recipients',n,'duplicate',true);end if;
 if p_audience='self' then
 select max(created_at) into last_send from public.sf_studio_dispatch where creator_id=uid and audience='self';
 remaining:=greatest(0,ceil(extract(epoch from (last_send+interval '10 seconds'-now())))::int);
 else
 select max(created_at) into last_send from public.sf_studio_dispatch where audience in ('all','user');
 remaining:=greatest(0,ceil(extract(epoch from (last_send+interval '60 seconds'-now())))::int);
 end if;
 if remaining>0 then return jsonb_build_object('recipients',0,'retry_after',remaining);end if;
 select count(*) into n from public.sf_profiles p join auth.users u on u.id=p.id where u.email_confirmed_at is not null
 and (p_audience='all' or (p_audience='self' and p.id=uid) or (p_audience='user' and p.id=p_target));
 if n=0 then raise exception 'No verified recipients' using errcode='22023';end if;
 if n>5000 then raise exception 'Audience exceeds safe dispatch limit' using errcode='22023';end if;
 insert into public.sf_notices(user_id,kind,title,body)
 select p.id,p_kind,btrim(p_title),btrim(p_body) from public.sf_profiles p join auth.users u on u.id=p.id
 where u.email_confirmed_at is not null and (p_audience='all' or (p_audience='self' and p.id=uid) or (p_audience='user' and p.id=p_target));
 get diagnostics n=row_count;
 insert into public.sf_studio_dispatch(creator_id,audience,recipients,request_id) values(uid,p_audience,n,p_request);
 return jsonb_build_object('recipients',n,'duplicate',false);
end;$$;
-- Old APKs benefit from the same independent rate limits.
create or replace function public.sf_studio_notify(p_audience text,p_kind text,p_title text,p_body text) returns int
language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if p_audience not in ('self','all') then raise exception 'Invalid notification audience' using errcode='22023';end if;
 r:=public.sf_studio_notify_v2(p_audience,p_kind,p_title,p_body,null,gen_random_uuid());
 if r ? 'retry_after' then raise exception 'Notification cooldown' using errcode='PT429';end if;
 return (r->>'recipients')::int;
end;$$;
revoke all on function public.sf_studio_notify_v2(text,text,text,text,uuid,uuid),public.sf_studio_notify(text,text,text,text) from public,anon,authenticated;
grant execute on function public.sf_studio_notify_v2(text,text,text,text,uuid,uuid),public.sf_studio_notify(text,text,text,text) to authenticated;
commit;
