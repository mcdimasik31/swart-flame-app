const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/006_books_shop.sql'),'utf8');
test('checkout uses verified account, idempotency, server price and locking',()=>{const p=sql.split('function public.sf_shop_checkout(')[1].split('$$;')[0];for(const pattern of [/sf_require_verified/,/pg_advisory_xact_lock/,/request_id=p_request/,/sf_shop_price\(p_items,p_code,true\)/,/p_expected_total/,/stock=stock-/])assert.match(p,pattern);});
test('price logic locks promo and variants',()=>{const p=sql.split('function public.sf_shop_price(')[1].split('$$;')[0];assert.match(p,/for update of v/);assert.match(p,/promo.used>=promo.max_uses/);assert.match(p,/promo.discount>discount/);});
test('reviews are unique and only approved reviews public',()=>{assert.match(sql,/unique\(book_id,user_id\)/);assert.match(sql,/r.state='approved'/);assert.match(sql,/state='pending'/);});
test('admin mutations require creator',()=>{for(const n of ['sf_book_save_chapter','sf_book_review_moderate','sf_shop_save_variant','sf_shop_save_promo'])assert.match(sql.split('function public.'+n+'(')[1].split('$$;')[0],/sf_require_creator/);});
