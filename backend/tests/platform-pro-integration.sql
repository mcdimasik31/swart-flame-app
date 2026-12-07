set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_studio_save_post_v3('20000000-0000-0000-0000-000000000001','news','Media','Test','',null,false,null,false,array['https://example.com/a.jpg'],'https://example.com/storage/v1/object/public/sf-post-video/abc.mp4');
do $$begin
 begin perform public.sf_studio_save_post_v3(null,'news','Bad','Bad','',null,false,null,false,array['http://invalid'],'');raise exception 'Invalid media accepted';exception when raise_exception then if sqlerrm<>'Invalid media' then raise;end if;end;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.sf_comment_submit('20000000-0000-0000-0000-000000000001','Before edit');
do $$declare cid uuid;begin
 cid:=(public.sf_comments_thread('20000000-0000-0000-0000-000000000001')->0->>'id')::uuid;
 perform public.sf_comment_edit(cid,'After edit');
 if public.sf_comments_thread('20000000-0000-0000-0000-000000000001')->0->>'body'<>'After edit' then raise exception 'Edit failed';end if;
 perform public.sf_evo_send('00000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000001','New message');
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$declare cid uuid; clan uuid;begin
 if (public.sf_evo_inbox()->0->>'unread')::int<>1 then raise exception 'Unread incorrect';end if;
 if public.sf_evo_chat_v2('00000000-0000-0000-0000-000000000002')->0->>'read_at' is null then raise exception 'Read receipt missing';end if;
 if (public.sf_evo_inbox()->0->>'unread')::int<>0 then raise exception 'Unread not cleared';end if;
 if public.sf_friend_profile('00000000-0000-0000-0000-000000000002') ? 'email' then raise exception 'Private email leaked';end if;
 if public.sf_friend_profile('00000000-0000-0000-0000-000000000002')->>'xp' is not null then raise exception 'Progress shared without opt-in';end if;
 perform public.sf_social_progress_set(true);
 cid:=(public.sf_comments_thread('20000000-0000-0000-0000-000000000001')->0->>'id')::uuid;
 begin perform public.sf_comment_edit(cid,'Other edit');raise exception 'Foreign edit allowed';exception when insufficient_privilege then null;end;
 perform public.sf_comment_submit_v2('20000000-0000-0000-0000-000000000001','Reply',cid);
 clan:=(public.sf_evo_clans_list()->0->>'id')::uuid;
 perform public.sf_clan_send(clan,'40000000-0000-0000-0000-000000000001','Clan test');
 if jsonb_array_length(public.sf_clan_chat(clan))<>1 then raise exception 'Clan chat missing';end if;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$begin
 begin perform public.sf_restriction_set('00000000-0000-0000-0000-000000000001','account',0,'Test reason');raise exception 'Owner restriction allowed';exception when insufficient_privilege then null;end;
 perform public.sf_restriction_set('00000000-0000-0000-0000-000000000002','communication',7,'Test reason');
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 if public.sf_my_restriction()->>'scope'<>'communication' then raise exception 'Restriction missing';end if;
 begin perform public.sf_clan_report('40000000-0000-0000-0000-000000000001');raise exception 'Nonmember report allowed';exception when insufficient_privilege then null;end;
 if public.sf_friend_profile('00000000-0000-0000-0000-000000000003')->>'xp' is null then raise exception 'Opt-in not reflected';end if;
 begin perform public.sf_comment_edit((public.sf_comments_thread('20000000-0000-0000-0000-000000000001')->0->>'id')::uuid,'Blocked');raise exception 'Restricted edit allowed';exception when insufficient_privilege then null;end;
 begin perform public.sf_clan_chat((public.sf_evo_clans_list()->0->>'id')::uuid);raise exception 'Nonmember chat allowed';exception when insufficient_privilege then null;end;
end;$$;
reset role;
do $$begin
 if (select count(*) from public.sf_notices)<>2 then raise exception 'Expected generic message and reply notices';end if;
 if exists(select 1 from public.sf_notices where body in ('New message','Reply')) then raise exception 'Private notification text leaked';end if;
 if (select cardinality(gallery) from public.sf_studio_posts limit 1)<>1 then raise exception 'Gallery not saved';end if;
end;$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_restriction_set('00000000-0000-0000-0000-000000000002','account',0,'Test account restriction');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 begin perform public.sf_evo_state();raise exception 'Restricted account accessed protected RPC';exception when insufficient_privilege then null;end;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_restriction_set('00000000-0000-0000-0000-000000000002','clear',0,'Test clear');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.sf_evo_clan_action('join',(public.sf_evo_clans_list()->0->>'id')::uuid);
select public.sf_clan_report('40000000-0000-0000-0000-000000000001');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$begin if jsonb_array_length(public.sf_clan_reports_admin())<>1 then raise exception 'Clan report missing';end if;perform public.sf_clan_moderate('40000000-0000-0000-0000-000000000001',true);end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin if jsonb_array_length(public.sf_clan_chat((public.sf_evo_clans_list()->0->>'id')::uuid))<>0 then raise exception 'Hidden clan message visible';end if;end;$$;
reset role;
