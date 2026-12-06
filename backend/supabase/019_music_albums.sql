begin;
create table if not exists public.sf_music_albums(
 id uuid primary key default gen_random_uuid(),title text not null check(char_length(btrim(title)) between 1 and 150),
 description text not null default '' check(char_length(description)<=3000),
 cover text not null default '' check(char_length(cover)<=2000 and (cover='' or cover like 'https://%')),
 published boolean not null default false,created_at timestamptz not null default now()
);
create table if not exists public.sf_music_details(
 track_id uuid primary key references public.sf_studio_catalog(id) on delete cascade,
 album_id uuid references public.sf_music_albums(id) on delete set null,
 track_no int not null default 1 check(track_no between 1 and 999),
 lyrics text not null default '' check(char_length(lyrics)<=20000)
);
alter table public.sf_music_albums enable row level security;
alter table public.sf_music_details enable row level security;
revoke all on public.sf_music_albums,public.sf_music_details from public,anon,authenticated;
grant all on public.sf_music_albums,public.sf_music_details to service_role;
create or replace function public.sf_music_library() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('albums',(select coalesce(jsonb_agg(to_jsonb(a) order by a.title,a.id),'[]'::jsonb) from (select id,title,description,cover from public.sf_music_albums where published order by title,id limit 100) a),
 'details',(select coalesce(jsonb_agg(jsonb_build_object('track_id',d.track_id,'album_id',case when a.published then d.album_id else null end,'track_no',d.track_no,'lyrics',d.lyrics) order by d.track_id),'[]'::jsonb)
 from public.sf_music_details d join public.sf_studio_catalog t on t.id=d.track_id and t.section='tracks' left join public.sf_music_albums a on a.id=d.album_id));
$$;
create or replace function public.sf_music_admin() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();
 return jsonb_build_object('albums',(select coalesce(jsonb_agg(to_jsonb(a) order by a.title),'[]'::jsonb) from public.sf_music_albums a),
 'details',(select coalesce(jsonb_agg(to_jsonb(d)),'[]'::jsonb) from public.sf_music_details d join public.sf_studio_catalog t on t.id=d.track_id and t.section='tracks'));
end;$$;
create or replace function public.sf_album_save(p_id uuid,p_title text,p_description text,p_cover text,p_published boolean) returns void language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 if p_id is null then insert into public.sf_music_albums(title,description,cover,published) values(btrim(p_title),coalesce(p_description,''),coalesce(p_cover,''),coalesce(p_published,false));
 else update public.sf_music_albums set title=btrim(p_title),description=coalesce(p_description,''),cover=coalesce(p_cover,''),published=coalesce(p_published,false) where id=p_id;
 if not found then raise exception 'Album unavailable';end if;end if;
end;$$;
create or replace function public.sf_music_details_save(p_track uuid,p_album uuid,p_no int,p_lyrics text) returns void language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 if not exists(select 1 from public.sf_studio_catalog where id=p_track and section='tracks') then raise exception 'Track unavailable' using errcode='22023';end if;
 insert into public.sf_music_details(track_id,album_id,track_no,lyrics) values(p_track,p_album,p_no,coalesce(p_lyrics,''))
 on conflict(track_id) do update set album_id=excluded.album_id,track_no=excluded.track_no,lyrics=excluded.lyrics;
end;$$;
revoke all on function public.sf_music_library(),public.sf_music_admin(),public.sf_album_save(uuid,text,text,text,boolean),public.sf_music_details_save(uuid,uuid,int,text) from public,anon,authenticated;
grant execute on function public.sf_music_library() to anon,authenticated;
grant execute on function public.sf_music_admin(),public.sf_album_save(uuid,text,text,text,boolean),public.sf_music_details_save(uuid,uuid,int,text) to authenticated;
notify pgrst,'reload schema';
commit;
