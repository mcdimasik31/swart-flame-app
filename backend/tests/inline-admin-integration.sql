set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.sf_comment_submit('20000000-0000-0000-0000-000000000001','Test comment');
do $$begin
 begin perform public.sf_profile_rename('Changed');raise exception 'rename allowed';exception when insufficient_privilege then null;end;
 begin perform public.sf_hidden_feed_set('max:test',true);raise exception 'citizen could hide post';exception when insufficient_privilege then null;end;
 begin perform public.sf_author_save('Test','','','[]');raise exception 'citizen could change author';exception when insufficient_privilege then null;end;
 begin perform public.sf_comment_delete_admin('00000000-0000-0000-0000-000000000001');raise exception 'citizen could delete comment';exception when insufficient_privilege then null;end;
end;$$;
reset role;
do $$begin
 if (select state from public.sf_comments limit 1) <> 'approved' then raise exception 'Comment not published';end if;
 begin update public.sf_profiles set display_name='Changed' where id='00000000-0000-0000-0000-000000000002';raise exception 'trigger allowed rename';exception when insufficient_privilege then null;end;
end;$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
select public.sf_hidden_feed_set('max:test',true);
select public.sf_author_save('Test author','Bio','','[{"label":"Site","url":"https://example.com"}]');
do $$begin
 if not (public.sf_hidden_feed_list() ? 'max:test') then raise exception 'Hide failed';end if;
 if public.sf_author_get()->>'name'<>'Test author' then raise exception 'Author save failed';end if;
end;$$;
reset role;
select public.sf_comment_delete_admin((select id from public.sf_comments limit 1));
do $$begin if exists(select 1 from public.sf_comments) then raise exception 'Delete failed';end if;end;$$;
