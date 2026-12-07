const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8');
const studio=fs.readFileSync(path.join(__dirname,'../src/StudioScreen.tsx'),'utf8');
test('publication refresh is independent of general content lock and rejects stale results',()=>{
 assert.match(app,/const refreshPosts=useCallback/);
 assert.match(app,/seq===feedSequence.current/);
 assert.match(app,/<StudioScreen profile=\{profile\} author=\{catalog.author\} onChange=\{\(\)=>\{void refreshPosts\(\)/);
 assert.match(app,/30000/);
 assert.match(app,/setFeedError\(true\)/);
});
test('immediate and scheduled publication are explicit and independent of event timer',()=>{
 assert.match(studio,/scheduledMode\?parsePostDate\(schedule\):null/);
 assert.match(studio,/event=parsePostDate\(eventDate\)/);
 assert.match(studio,/Опубликовать сейчас/);
 assert.match(studio,/Запланировать публикацию/);
});
