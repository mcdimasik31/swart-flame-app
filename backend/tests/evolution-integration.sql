-- Run after fixture and 022 with ON_ERROR_STOP=1.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.sf_evo_admin('code','{"code":"TEST2026","xp":10,"sparks":30,"limit":1,"days":7}');
select public.sf_evo_admin('puzzle','{"title":"Test","question":"Two plus two?","answer":"four","xp":20,"sparks":10}');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$begin
 begin perform public.sf_evo_admin('code','{"code":"BADCODE","xp":10,"sparks":10,"limit":1,"days":7}');raise exception 'A could issue currency';exception when insufficient_privilege then null;end;
 if (public.sf_evo_admin_state()->>'can_manage_rewards')::boolean then raise exception 'A can manage rewards';end if;
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$declare a jsonb;b jsonb;c jsonb;p uuid;begin
 a:=public.sf_evo_reward('chest');b:=public.sf_evo_reward('chest');
 if a->>'sparks' is distinct from b->>'sparks' or (a->>'sparks')::int not between 10 and 30 then raise exception 'Chest not idempotent';end if;
 c:=public.sf_evo_reward('code','test2026');if not (c->>'ok')::boolean then raise exception 'Code rejected';end if;
 c:=public.sf_evo_reward('code','TEST2026');if not (c->>'ok')::boolean then raise exception 'Code retry rejected';end if;
 p:=(public.sf_evo_state()->'puzzles'->0->>'id')::uuid;
 if public.sf_evo_state()->'puzzles'->0 ? 'answer' then raise exception 'Answer leaked';end if;
 if (public.sf_evo_solve(p,'wrong')->>'ok')::boolean then raise exception 'Wrong answer accepted';end if;
 if not (public.sf_evo_solve(p,' FOUR ')->>'ok')::boolean then raise exception 'Correct answer rejected';end if;
 begin perform public.sf_evo_admin_state();raise exception 'Citizen got admin data';exception when insufficient_privilege then null;end;
 begin perform public.sf_evo_reward('title','Бессмертный');raise exception 'Locked title accepted';exception when raise_exception then if sqlerrm<>'Title unavailable' then raise;end if;end;
 perform public.sf_evo_send('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','Test message');
 perform public.sf_evo_send('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','Test message');
 if jsonb_array_length(public.sf_evo_chat('00000000-0000-0000-0000-000000000003'))<>1 then raise exception 'Duplicate message';end if;
 perform public.sf_evo_clan_action('create',null,'Test clan','Test description');
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$declare cid uuid;begin
 if (public.sf_evo_reward('code','TEST2026')->>'ok')::boolean then raise exception 'Code cap bypassed';end if;
 if jsonb_array_length(public.sf_evo_chat('00000000-0000-0000-0000-000000000002'))<>1 then raise exception 'Friend cannot read message';end if;
 perform public.sf_evo_report('10000000-0000-0000-0000-000000000001');
 cid:=(public.sf_evo_clans_list()->0->>'id')::uuid;
 perform public.sf_evo_clan_action('join',cid);
end;$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$begin
 begin perform public.sf_evo_chat('00000000-0000-0000-0000-000000000002');raise exception 'Admin can read private chat';exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.sf_evo_admin_state()->'reports')<>1 then raise exception 'Report missing';end if;
 perform public.sf_evo_admin('hide_report','{"id":"10000000-0000-0000-0000-000000000001"}');
end;$$;
reset role;
do $$begin
 if (select count(*) from public.sf_xp_ledger where event_key like 'evo-chest:%')<>1 then raise exception 'Duplicate chest ledger';end if;
 if (select count(*) from public.sf_evo_code_claims)<>1 then raise exception 'Duplicate code';end if;
 if (select count(*) from public.sf_evo_messages)<>1 then raise exception 'Duplicate message';end if;
 if not (select hidden from public.sf_evo_messages limit 1) then raise exception 'Moderation failed';end if;
end;$$;
update public.sf_social_preferences set discoverable=false where user_id='00000000-0000-0000-0000-000000000002';
insert into public.sf_social_blocks values ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
do $$begin
 if (select owner from public.sf_evo_clans where active) <> '00000000-0000-0000-0000-000000000003'::uuid then raise exception 'Clan transfer failed';end if;
 if exists(select 1 from public.sf_evo_clan_members where user_id='00000000-0000-0000-0000-000000000002') then raise exception 'Hidden member remained';end if;
end;$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin
 begin perform public.sf_evo_chat('00000000-0000-0000-0000-000000000002');raise exception 'Blocked chat accessible';exception when insufficient_privilege then null;end;
 begin perform * from public.sf_evo_messages;raise exception 'Direct table read allowed';exception when insufficient_privilege then null;end;
end;$$;
reset role;
