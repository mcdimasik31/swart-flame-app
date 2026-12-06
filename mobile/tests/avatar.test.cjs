const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/012_private_avatars.sql'),'utf8');
test('private owner-only avatar storage',()=>{assert.match(sql,/public=false/);assert.match(sql,/2097152/);assert.equal((sql.match(/name=\(select auth.uid\(\)\)::text\|\|'\/avatar'/g)||[]).length,5);assert.doesNotMatch(sql,/to anon/);});
