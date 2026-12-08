const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../../backend/supabase/026_community_pro.sql'),'utf8');
test('presence defaults to private and expires',()=>{assert.match(sql,/share_presence boolean not null default false/);assert.match(sql,/interval '25 seconds'/);assert.match(sql,/interval '8 seconds'/);assert.match(sql,/sf_evo_friend\(uid,p_other\)/);});
test('replies and reactions are scoped to participants',()=>{assert.match(sql,/m.sender=uid and m.recipient=p_other/);assert.match(sql,/uid in\(sender,recipient\)/);assert.match(sql,/primary key\(message_id,user_id\)/);});
test('retired modules absent from current UI',()=>{for(const f of ['SocialScreen.tsx','EvolutionSocial.tsx','SocialPro.tsx','EvolutionStudio.tsx','AnalyticsPanel.tsx'])assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../src',f),'utf8'),/Clan(?:sPanel|ChatPanel|ModerationPanel)|Клан|клан/);});
const {timedLyrics,lyricIndex}=require('../src/lyrics.ts');
test('LRC timecodes sort, multiple times and active index',()=>{const l=timedLyrics('[01:00.50]Later\n[00:02.1][00:03.200]First\n[00:99]Bad');assert.deepEqual(l,[{at:2.1,text:'First'},{at:3.2,text:'First'},{at:60.5,text:'Later'}]);assert.equal(lyricIndex(l,1),-1);assert.equal(lyricIndex(l,3.2),1);});
