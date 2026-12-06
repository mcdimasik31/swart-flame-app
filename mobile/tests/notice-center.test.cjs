const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/010_notice_center.sql'),'utf8');
test('notice mutations affect only authenticated owner',()=>{for(const n of ['sf_notice_unread_count','sf_notice_mark_all','sf_notice_dismiss_all'])assert.match(sql.split('function public.'+n+'(')[1].split('$$;')[0],/user_id=auth.uid\(\)/);assert.match(sql,/dismissed_at is null/);assert.match(sql,/acknowledged_at=coalesce/);});
