const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/004_creator_studio.sql'),'utf8');
test('studio mutations check creator on server',()=>{for(const name of ['save_post','delete_post','reward','notify','overview']){const part=sql.split('function public.sf_studio_'+name+'(')[1];assert.ok(part);assert.match(part.split('$$;')[0],/public\.sf_require_creator\(\)/);}});
test('storage writes are restricted to creator',()=>{assert.match(sql,/for insert to authenticated with check\([\s\S]*?public\.sf_is_creator\(\)/);assert.match(sql,/for delete to authenticated using\(bucket_id='sf-banners' and public\.sf_is_creator\(\)\)/);});
test('broadcast requires server role, rate and audience limits',()=>{assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/interval '60 seconds'/);assert.match(sql,/n>5000/);assert.match(sql,/u\.email_confirmed_at is not null/);});
