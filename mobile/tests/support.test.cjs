const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/009_support_analytics.sql'),'utf8');
test('support list private and admin analytics protected',()=>{assert.match(sql,/where p_admin or t.user_id=uid/);assert.match(sql,/if p_admin then perform public.sf_require_creator/);assert.match(sql.split('function public.sf_studio_analytics(')[1].split('$$;')[0],/sf_require_creator/);assert.match(sql,/revoke all on public.sf_support_tickets/);});

test('analytics uses an explicit non-keyword alias and preserves JSON key',()=>{assert.match(sql,/AS visit_day/);assert.match(sql,/'day',d\.visit_day/);assert.doesNotMatch(sql,/::date day,/);});
