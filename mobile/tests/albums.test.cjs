const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/019_music_albums.sql'),'utf8');
test('album publication and creator permissions',()=>{assert.match(sql,/where published/);assert.match(sql,/case when a.published then d.album_id else null end/);assert.match(sql,/perform public.sf_require_creator\(\)/);assert.match(sql,/section='tracks'/);assert.match(sql,/revoke all on public.sf_music_albums/);});
