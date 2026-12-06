const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/007_notifications_fix.sql'),'utf8');
test('separate notification cooldowns and idempotency',()=>{assert.match(sql,/audience='self'/);assert.match(sql,/interval '10 seconds'/);assert.match(sql,/audience in \('all','user'\)/);assert.match(sql,/interval '60 seconds'/);assert.match(sql,/creator_id=uid and request_id=p_request/);assert.match(sql,/sf_require_creator/);});
test('old client receives real rate limit status',()=>assert.match(sql,/errcode='PT429'/));
