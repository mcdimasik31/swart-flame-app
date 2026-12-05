const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sql=fs.readFileSync(require('node:path').join(__dirname,'../../backend/supabase/005_universe.sql'),'utf8');
test('future posts hidden by RLS',()=>assert.match(sql,/create policy sf_studio_posts_public[^;]*published_at<=now\(\)/));
test('creator only RPCs',()=>{for(const name of ['sf_studio_save_post_v2','sf_studio_posts_all','sf_catalog_save','sf_catalog_delete','sf_studio_users','sf_studio_audit_list'])assert.match(sql.split('function public.'+name+'(')[1].split('$$;')[0],/sf_require_creator\(\)/);});
test('unique likes and views per account',()=>{assert.match(sql,/primary key\(post_id,user_id\)/);assert.match(sql,/u.email_confirmed_at is not null/);});
