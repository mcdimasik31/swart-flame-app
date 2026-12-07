-- Apply after 020. Preserve all accounts and the existing owner UUID.
begin;
-- Only the existing owner or the sole verified creator can become A+ automatically.
insert into public.sf_studio_owner(singleton,user_id)
select true,min(p.id::text)::uuid from public.sf_profiles p join auth.users u on u.id=p.id
where p.role='creator' and u.email_confirmed_at is not null having count(*)=1
on conflict(singleton) do nothing;
create or replace function public.sf_my_admin_flag() returns text
language sql stable security definer set search_path='' as $$
 select case when public.sf_is_studio_owner() then 'A+' when public.sf_is_creator() then 'A' else '' end;
$$;
create or replace function public.sf_studio_users_flags(p_query text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.sf_require_creator();
 return coalesce((select jsonb_agg(to_jsonb(u)||jsonb_build_object('admin_flag',case when u.role='creator' then case when exists(select 1 from public.sf_studio_owner o where o.user_id=u.id) then 'A+' else 'A' end else '' end) order by u.created_at desc) from public.sf_studio_users(p_query) u),'[]'::jsonb);
end;$$;
revoke all on function public.sf_my_admin_flag(),public.sf_studio_users_flags(text) from public,anon,authenticated;
grant execute on function public.sf_my_admin_flag(),public.sf_studio_users_flags(text) to authenticated;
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
 'admin_flag',case when p.role='creator' then case when exists(select 1 from public.sf_studio_owner where user_id=p.id) then 'A+' else 'A' end else '' end,
 'can_edit',public.sf_is_studio_owner() or (p.role='citizen' and p.id<>auth.uid()),
 'can_assign_role',public.sf_is_studio_owner() and not exists(select 1 from public.sf_studio_owner where user_id=p.id))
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
 if p_id is null then raise exception 'Member required' using errcode='22023';end if;
 -- A+ may edit own profile and any administrator; the unique owner cannot demote themselves.
 if exists(select 1 from public.sf_studio_owner where user_id=p_id) and (not public.sf_is_studio_owner() or p_role is distinct from 'creator') then raise exception 'Protected owner role' using errcode='42501';end if;
 select role into old_role from public.sf_profiles where id=p_id for update;
 if not found then raise exception 'Member not found';end if;
 if (p_id=auth.uid() or old_role='creator' or p_role is distinct from old_role) and not public.sf_is_studio_owner() then raise exception 'Owner access required' using errcode='42501';end if;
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

notify pgrst,'reload schema';
commit;
