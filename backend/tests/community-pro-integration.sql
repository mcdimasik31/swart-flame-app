-- Run after 025 integration, in disposable CI database.
update public.sf_evo_messages set created_at=now()-interval '2 days';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 begin perform public.sf_evo_clans_list();raise exception 'Retired RPC still accessible';exception when insufficient_privilege then null;end;
 if public.sf_presence_get() then raise exception 'Presence must be opt-in';end if;
 perform public.sf_presence_set(true);
 perform public.sf_chat_heartbeat('00000000-0000-0000-0000-000000000003',true);
 perform public.sf_chat_send_v4('00000000-0000-0000-0000-000000000003','70000000-0000-0000-0000-000000000001','First',null,false);
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin
 if not (public.sf_chat_presence('00000000-0000-0000-0000-000000000002')->>'typing')::boolean then raise exception 'Typing absent';end if;
 perform public.sf_chat_reaction('70000000-0000-0000-0000-000000000001','heart');
 perform public.sf_chat_send_v4('00000000-0000-0000-0000-000000000002','70000000-0000-0000-0000-000000000002','Reply','70000000-0000-0000-0000-000000000001',false);
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$declare rows jsonb;begin
 rows:=public.sf_chat_v4('00000000-0000-0000-0000-000000000003');
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'id'='70000000-0000-0000-0000-000000000001' and x->>'other_reaction'='heart') then raise exception 'Reaction missing';end if;
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'id'='70000000-0000-0000-0000-000000000002' and x->>'reply_body'='First') then raise exception 'Reply missing';end if;
 perform public.sf_presence_set(false);
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin
 if (public.sf_chat_presence('00000000-0000-0000-0000-000000000002')->>'online')::boolean then raise exception 'Opt-out ignored';end if;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$begin
 begin perform public.sf_chat_reaction('70000000-0000-0000-0000-000000000001','like');raise exception 'Foreign reaction allowed';exception when insufficient_privilege then null;end;
 begin perform public.sf_chat_presence('00000000-0000-0000-0000-000000000002');raise exception 'Foreign presence visible';exception when insufficient_privilege then null;end;
end;$$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_restriction_set('00000000-0000-0000-0000-000000000002','account',0,'Test auth');
reset role;
set role supabase_auth_admin;
do $$begin
 if public.sf_auth_access_hook('{"user_id":"00000000-0000-0000-0000-000000000002","claims":{}}')->'error' is null then raise exception 'Restricted token accepted';end if;
 if public.sf_auth_access_hook('{"user_id":"00000000-0000-0000-0000-000000000001","claims":{"test":"unchanged"}}')->'claims'->>'test'<>'unchanged' then raise exception 'Owner claims altered';end if;
end;$$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_restriction_set('00000000-0000-0000-0000-000000000002','clear',0,'Clear auth');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 begin perform public.sf_chat_cleanup_claim();raise exception 'Citizen can clean files';exception when insufficient_privilege then null;end;
end;$$;
reset role;
insert into public.sf_chat_media(id,sender,recipient,path,kind,mime,bytes,created_at) values('70000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000003.jpg','image','image/jpeg',100,now()-interval '2 days');
set role service_role;
do $$begin
 if not exists(select 1 from jsonb_array_elements(public.sf_chat_cleanup_claim()) x where x->>'id'='70000000-0000-0000-0000-000000000003') then raise exception 'Cleanup candidate missing';end if;
 if not public.sf_chat_cleanup_finish('70000000-0000-0000-0000-000000000003') then raise exception 'Cleanup metadata retained';end if;
end;$$;
reset role;
