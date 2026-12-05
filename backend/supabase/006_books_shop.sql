-- Apply after 001–005. Books and merchandise from the existing catalog remain available.
begin;
create or replace function public.sf_require_verified() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then
 raise exception 'Verified account required' using errcode='42501';end if;
 return uid;
end;$$;
revoke all on function public.sf_require_verified() from public,anon,authenticated;

create table if not exists public.sf_book_chapters(
 id uuid primary key default gen_random_uuid(),
 book_id uuid not null references public.sf_studio_catalog(id) on delete cascade,
 chapter_no int not null check(chapter_no between 1 and 999),
 title text not null check(char_length(title) between 1 and 200),
 body text not null check(char_length(body) between 1 and 60000),
 unique(book_id,chapter_no)
);
create table if not exists public.sf_book_reviews(
 id uuid primary key default gen_random_uuid(),
 book_id uuid not null references public.sf_studio_catalog(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 stars int not null check(stars between 1 and 5),
 body text not null check(char_length(body)<=2000),
 state text not null default 'pending' check(state in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 unique(book_id,user_id)
);
alter table public.sf_book_chapters enable row level security;
alter table public.sf_book_reviews enable row level security;
revoke all on public.sf_book_chapters,public.sf_book_reviews from public,anon,authenticated;
grant all on public.sf_book_chapters,public.sf_book_reviews to service_role;
grant select on public.sf_book_chapters to anon,authenticated;
drop policy if exists sf_chapters_public on public.sf_book_chapters;
create policy sf_chapters_public on public.sf_book_chapters for select to anon,authenticated using(
 exists(select 1 from public.sf_studio_catalog c where c.id=book_id and c.section='books'));
create or replace function public.sf_book_save_chapter(p_book uuid,p_no int,p_title text,p_body text) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 if not exists(select 1 from public.sf_studio_catalog where id=p_book and section='books') then raise exception 'Book not found';end if;
 insert into public.sf_book_chapters(book_id,chapter_no,title,body) values(p_book,p_no,btrim(p_title),p_body)
 on conflict(book_id,chapter_no) do update set title=excluded.title,body=excluded.body;
end;$$;
create or replace function public.sf_book_delete_chapter(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();delete from public.sf_book_chapters where id=p_id;end;$$;
create or replace function public.sf_book_reviews_public(p_book uuid)
returns table(id uuid,display_name text,stars int,body text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,p.display_name,r.stars,r.body,r.created_at from public.sf_book_reviews r join public.sf_profiles p on p.id=r.user_id
 join public.sf_studio_catalog c on c.id=r.book_id and c.section='books'
 where r.book_id=p_book and r.state='approved' order by r.created_at desc limit 100;
$$;
create or replace function public.sf_book_review_submit(p_book uuid,p_stars int,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin
 if not exists(select 1 from public.sf_studio_catalog where id=p_book and section='books') then raise exception 'Book not found';end if;
 insert into public.sf_book_reviews(book_id,user_id,stars,body) values(p_book,uid,p_stars,btrim(coalesce(p_body,'')))
 on conflict(book_id,user_id) do update set stars=excluded.stars,body=excluded.body,state='pending',created_at=now();
end;$$;
create or replace function public.sf_book_review_queue()
returns table(id uuid,book_title text,display_name text,stars int,body text,state text)
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();
 return query select r.id,c.title,p.display_name,r.stars,r.body,r.state from public.sf_book_reviews r
 join public.sf_studio_catalog c on c.id=r.book_id join public.sf_profiles p on p.id=r.user_id
 order by (r.state='pending') desc,r.created_at desc limit 100;
end;$$;
create or replace function public.sf_book_review_moderate(p_id uuid,p_approved boolean) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 update public.sf_book_reviews set state=case when p_approved then 'approved' else 'rejected' end where id=p_id;
end;$$;
revoke all on function public.sf_book_save_chapter(uuid,int,text,text),public.sf_book_delete_chapter(uuid),public.sf_book_reviews_public(uuid),public.sf_book_review_submit(uuid,int,text),public.sf_book_review_queue(),public.sf_book_review_moderate(uuid,boolean) from public,anon,authenticated;
grant execute on function public.sf_book_reviews_public(uuid) to anon,authenticated;
grant execute on function public.sf_book_save_chapter(uuid,int,text,text),public.sf_book_delete_chapter(uuid),public.sf_book_review_submit(uuid,int,text),public.sf_book_review_queue(),public.sf_book_review_moderate(uuid,boolean) to authenticated;

-- One merchandise variant per row. All amounts are integer kopecks.
create table if not exists public.sf_shop_variants(
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.sf_studio_catalog(id) on delete restrict,
 label text not null check(char_length(label) between 1 and 100),
 price_kopecks int not null check(price_kopecks between 1 and 100000000),
 stock int not null check(stock between 0 and 100000),
 active boolean not null default true,
 unique(product_id,label)
);
create table if not exists public.sf_shop_promos(
 code text primary key check(code ~ '^[A-Z0-9_-]{3,30}$'),
 discount int not null check(discount between 1 and 90),
 expires_at timestamptz not null,
 max_uses int not null check(max_uses between 1 and 100000),
 used int not null default 0 check(used>=0),
 active boolean not null default true
);
create table if not exists public.sf_shop_orders(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 state text not null default 'new' check(state in ('new','confirmed','completed','cancelled')),
 subtotal bigint not null check(subtotal>=0),
 discount int not null check(discount between 0 and 90),
 total bigint not null check(total>=0),
 promo text references public.sf_shop_promos(code),
 items jsonb not null,
 created_at timestamptz not null default now(),
 unique(user_id,request_id)
);
alter table public.sf_shop_variants enable row level security;
alter table public.sf_shop_promos enable row level security;
alter table public.sf_shop_orders enable row level security;
revoke all on public.sf_shop_variants,public.sf_shop_promos,public.sf_shop_orders from public,anon,authenticated;
grant all on public.sf_shop_variants,public.sf_shop_promos,public.sf_shop_orders to service_role;
grant select on public.sf_shop_variants to anon,authenticated;
drop policy if exists sf_variants_public on public.sf_shop_variants;
create policy sf_variants_public on public.sf_shop_variants for select to anon,authenticated using(active and exists(select 1 from public.sf_studio_catalog c where c.id=product_id and c.section='merch'));
create or replace function public.sf_shop_save_variant(p_id uuid,p_product uuid,p_label text,p_price int,p_stock int,p_active boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin perform public.sf_require_creator();
 if not exists(select 1 from public.sf_studio_catalog where id=p_product and section='merch') then raise exception 'Product not found';end if;
 if p_id is null then insert into public.sf_shop_variants(product_id,label,price_kopecks,stock,active)
 values(p_product,btrim(p_label),p_price,p_stock,p_active) returning id into result;
 else update public.sf_shop_variants set label=btrim(p_label),price_kopecks=p_price,stock=p_stock,active=p_active
 where id=p_id and product_id=p_product returning id into result;
 if result is null then raise exception 'Variant not found';end if;end if;
 return result;
end;$$;
create or replace function public.sf_shop_variants_admin() returns setof public.sf_shop_variants
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_shop_variants order by product_id,label limit 1000;end;$$;
create or replace function public.sf_shop_save_promo(p_code text,p_discount int,p_expires timestamptz,p_max int,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_creator();
 insert into public.sf_shop_promos(code,discount,expires_at,max_uses,active) values(upper(btrim(p_code)),p_discount,p_expires,p_max,p_active)
 on conflict(code) do update set discount=excluded.discount,expires_at=excluded.expires_at,max_uses=excluded.max_uses,active=excluded.active;
end;$$;
create or replace function public.sf_shop_promos_admin() returns setof public.sf_shop_promos
language plpgsql stable security definer set search_path='' as $$
begin perform public.sf_require_creator();return query select * from public.sf_shop_promos order by code limit 200;end;$$;
-- Shared price validation for quote and checkout; no client-supplied prices accepted.
create or replace function public.sf_shop_price(p_items jsonb,p_code text,p_lock boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare line record; variant record; promo public.sf_shop_promos%rowtype;
 subtotal bigint:=0; discount int:=10; chosen text:=null; snapshot jsonb:='[]'::jsonb; cnt int:=0;
begin
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Invalid cart';end if;
 if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Invalid cart size';end if;
 if nullif(btrim(coalesce(p_code,'')),'') is not null then
 if p_lock then select * into promo from public.sf_shop_promos where code=upper(btrim(p_code)) for update;
 else select * into promo from public.sf_shop_promos where code=upper(btrim(p_code));end if;
 if not found or not promo.active or promo.expires_at<=now() or promo.used>=promo.max_uses then raise exception 'Promo unavailable' using errcode='22023';end if;
 if promo.discount>discount then discount:=promo.discount;chosen:=promo.code;end if;
 end if;
 -- deterministic locking order prevents stock races; reject duplicate IDs.
 for line in select * from jsonb_to_recordset(p_items) as x(id uuid,qty int) order by id loop
 if line.id is null or line.qty is null or line.qty not between 1 and 20 or exists(select 1 from jsonb_array_elements(snapshot) s where s->>'id'=line.id::text) then raise exception 'Invalid cart line';end if;
 if p_lock then
 select v.*,c.title into variant from public.sf_shop_variants v join public.sf_studio_catalog c on c.id=v.product_id and c.section='merch' where v.id=line.id and v.active for update of v;
 else select v.*,c.title into variant from public.sf_shop_variants v join public.sf_studio_catalog c on c.id=v.product_id and c.section='merch' where v.id=line.id and v.active;end if;
 if not found or variant.stock<line.qty then raise exception 'Stock unavailable' using errcode='22023';end if;
 subtotal:=subtotal+variant.price_kopecks::bigint*line.qty;
 snapshot:=snapshot||jsonb_build_array(jsonb_build_object('id',line.id,'title',variant.title,'label',variant.label,'qty',line.qty,'price_kopecks',variant.price_kopecks));
 cnt:=cnt+line.qty;
 end loop;
 if cnt>100 then raise exception 'Cart quantity exceeds limit';end if;
 return jsonb_build_object('subtotal',subtotal,'discount',discount,'total',round(subtotal::numeric*(100-discount)/100)::bigint,'promo',chosen,'items',snapshot);
end;$$;
revoke all on function public.sf_shop_price(jsonb,text,boolean) from public,anon,authenticated;
create or replace function public.sf_shop_quote(p_items jsonb,p_code text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
begin perform public.sf_require_verified();return public.sf_shop_price(p_items,p_code,false);end;$$;
create or replace function public.sf_shop_checkout(p_items jsonb,p_code text,p_request uuid,p_expected_total bigint) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); q jsonb; line jsonb; result uuid;
begin
 if p_request is null then raise exception 'Request ID required';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select id into result from public.sf_shop_orders where user_id=uid and request_id=p_request;
 if found then return result;end if;
 if (select count(*) from public.sf_shop_orders where user_id=uid and state in ('new','confirmed'))>=5 then raise exception 'Too many open orders';end if;
 q:=public.sf_shop_price(p_items,p_code,true);
 if p_expected_total is null or (q->>'total')::bigint<>p_expected_total then raise exception 'Price changed; refresh quote' using errcode='22023';end if;
 for line in select * from jsonb_array_elements(q->'items') loop
 update public.sf_shop_variants set stock=stock-(line->>'qty')::int where id=(line->>'id')::uuid;
 end loop;
 if q->>'promo' is not null then update public.sf_shop_promos set used=used+1 where code=q->>'promo';end if;
 insert into public.sf_shop_orders(user_id,request_id,subtotal,discount,total,promo,items)
 values(uid,p_request,(q->>'subtotal')::bigint,(q->>'discount')::int,(q->>'total')::bigint,q->>'promo',q->'items') returning id into result;
 return result;
end;$$;
create or replace function public.sf_shop_orders_list(p_admin boolean default false) returns setof public.sf_shop_orders
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified();
begin if p_admin then perform public.sf_require_creator();end if;
 return query select * from public.sf_shop_orders o where p_admin or o.user_id=uid order by o.created_at desc limit 100;
end;$$;
create or replace function public.sf_shop_order_state(p_id uuid,p_state text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.sf_require_verified(); o public.sf_shop_orders%rowtype; line jsonb; admin boolean:=public.sf_is_creator();
begin
 select * into o from public.sf_shop_orders where id=p_id for update;
 if not found or (not admin and o.user_id<>uid) then raise exception 'Order unavailable' using errcode='42501';end if;
 if o.state=p_state then return;end if;
 if not ((o.state='new' and p_state='cancelled') or (admin and o.state='new' and p_state='confirmed') or (admin and o.state='confirmed' and p_state in ('completed','cancelled'))) then raise exception 'Invalid transition';end if;
 if p_state='cancelled' then
 if o.promo is not null then update public.sf_shop_promos set used=greatest(0,used-1) where code=o.promo;end if;
 for line in select value from jsonb_array_elements(o.items) order by value->>'id' loop
 update public.sf_shop_variants set stock=stock+(line->>'qty')::int where id=(line->>'id')::uuid;
 end loop;
 end if;
 update public.sf_shop_orders set state=p_state where id=p_id;
end;$$;
revoke all on function public.sf_shop_save_variant(uuid,uuid,text,int,int,boolean),public.sf_shop_variants_admin(),public.sf_shop_save_promo(text,int,timestamptz,int,boolean),public.sf_shop_promos_admin(),public.sf_shop_quote(jsonb,text),public.sf_shop_checkout(jsonb,text,uuid,bigint),public.sf_shop_orders_list(boolean),public.sf_shop_order_state(uuid,text) from public,anon,authenticated;
grant execute on function public.sf_shop_save_variant(uuid,uuid,text,int,int,boolean),public.sf_shop_variants_admin(),public.sf_shop_save_promo(text,int,timestamptz,int,boolean),public.sf_shop_promos_admin(),public.sf_shop_quote(jsonb,text),public.sf_shop_checkout(jsonb,text,uuid,bigint),public.sf_shop_orders_list(boolean),public.sf_shop_order_state(uuid,text) to authenticated;
drop trigger if exists sf_audit_chapters on public.sf_book_chapters;
create trigger sf_audit_chapters after insert or update or delete on public.sf_book_chapters for each row execute function public.sf_audit_change();
drop trigger if exists sf_audit_variants on public.sf_shop_variants;
create trigger sf_audit_variants after insert or update on public.sf_shop_variants for each row execute function public.sf_audit_change();
drop trigger if exists sf_audit_orders on public.sf_shop_orders;
create trigger sf_audit_orders after insert or update on public.sf_shop_orders for each row execute function public.sf_audit_change();
commit;
