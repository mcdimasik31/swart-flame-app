set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$declare p text;begin
 p:=public.sf_chat_reserve('00000000-0000-0000-0000-000000000003','50000000-0000-0000-0000-000000000001','image','image/jpeg',100);
 if not public.sf_chat_object_write(p) then raise exception 'Upload reservation inaccessible';end if;
 if public.sf_chat_object_read(p) then raise exception 'Unsent attachment readable';end if;
 insert into storage.objects(bucket_id,name,metadata) values('sf-chat-private',p,'{"size":100}');
 perform public.sf_chat_send_media('00000000-0000-0000-0000-000000000003','50000000-0000-0000-0000-000000000001','Attachment test');
 if not public.sf_chat_object_read(p) then raise exception 'Sender cannot read attachment';end if;
 if public.sf_chat_object_write(p) then raise exception 'Sent object still writable';end if;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$declare p text;begin
 p:=(public.sf_chat_v3('00000000-0000-0000-0000-000000000002')->-1->>'media_path');
 if p is null or not public.sf_chat_object_read(p) then raise exception 'Recipient cannot read media';end if;
 if (select count(*) from public.sf_live_signal where user_id<>'00000000-0000-0000-0000-000000000003')<>0 then raise exception 'Foreign realtime signal leaked';end if;
 if (select count(*) from public.sf_live_signal)<>1 then raise exception 'Recipient signal missing';end if;
 begin perform public.sf_chat_edit('50000000-0000-0000-0000-000000000001','bad',false);raise exception 'Foreign edit allowed';exception when insufficient_privilege then null;end;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$begin
 if public.sf_chat_object_read('00000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.jpg') then raise exception 'Admin can read private media';end if;
 begin perform public.sf_runtime_set(true,'test');raise exception 'A changed runtime';exception when insufficient_privilege then null;end;
 begin perform public.sf_push_claim(gen_random_uuid(),gen_random_uuid());raise exception 'Client can claim push';exception when insufficient_privilege then null;end;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_runtime_set(true,'Test maintenance');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 begin perform public.sf_evo_state();raise exception 'Maintenance bypassed';exception when sqlstate 'PT503' then null;end;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_runtime_set(false,'');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.sf_chat_edit('50000000-0000-0000-0000-000000000001','',true);
do $$begin if public.sf_chat_object_read('00000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.jpg') then raise exception 'Hidden attachment accessible';end if;end;$$;
reset role;
insert into public.sf_notices(id,user_id,kind,title,body) values('60000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','reminder','Test','Private');
set role service_role;
do $$declare id uuid:='60000000-0000-0000-0000-000000000001';a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();r jsonb;begin
 r:=public.sf_push_claim(id,a);
 if r->>'device_token' is null then raise exception 'Push claim failed';end if;
 if public.sf_push_claim(id,b) is not null then raise exception 'Duplicate lease';end if;
 if public.sf_push_finish(id,b,'sent','ticket','token') then raise exception 'Foreign lease finalized';end if;
 if not public.sf_push_finish(id,a,'sent','ticket','token') then raise exception 'Lease not finalized';end if;
 if public.sf_push_claim(id,b) is not null then raise exception 'Sent push reclaimed';end if;
end;$$;
reset role;
update public.sf_studio_posts set published_at=now(),story_until=now()+interval '1 hour' where id='20000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.sf_story_seen('20000000-0000-0000-0000-000000000001');
select public.sf_story_seen('20000000-0000-0000-0000-000000000001');
do $$begin if public.sf_story_count('20000000-0000-0000-0000-000000000001')<>1 then raise exception 'Duplicate story views';end if;end;$$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_studio_save_post_v3('20000000-0000-0000-0000-000000000001','news','New title','New body','',null,false,null,false,array[]::text[],'');
do $$declare ver uuid;begin
 ver:=(public.sf_post_history('20000000-0000-0000-0000-000000000001')->0->>'id')::uuid;
 if ver is null then raise exception 'Missing post revision';end if;
 perform public.sf_post_version_restore('20000000-0000-0000-0000-000000000001',ver);
 perform public.sf_studio_delete_post('20000000-0000-0000-0000-000000000001');
 if jsonb_array_length(public.sf_post_trash())<>1 then raise exception 'Archive missing';end if;
 if exists(select 1 from public.sf_studio_posts_all() where id='20000000-0000-0000-0000-000000000001') then raise exception 'Archived post in admin list';end if;
 if jsonb_array_length(public.sf_comments_thread('20000000-0000-0000-0000-000000000001'))<>0 then raise exception 'Archived post exposed';end if;
 perform public.sf_post_restore('20000000-0000-0000-0000-000000000001');
 if not exists(select 1 from public.sf_studio_posts_all() where id='20000000-0000-0000-0000-000000000001') then raise exception 'Restore failed';end if;
end;$$;
reset role;
do $$begin if not exists(select 1 from public.sf_comments where post_id='20000000-0000-0000-0000-000000000001') then raise exception 'Comments lost on archive';end if;end;$$;
