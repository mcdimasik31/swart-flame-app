const test=require('node:test');const assert=require('node:assert/strict');const {newNotices,channelId}=require('../src/noticeSnapshot.ts');
const old={id:'a',kind:'news',created_at:'2026-12-06T10:00:00Z'},fresh={id:'b',kind:'news',created_at:'2026-12-06T10:01:00Z'};
test('silent baseline and repeat prevention',()=>{const a={count:1,recent:[old]},b={count:2,recent:[fresh,old]};assert.deepEqual(newNotices(null,a),[]);assert.deepEqual(newNotices(a,b),[fresh]);assert.deepEqual(newNotices(b,b),[]);assert.deepEqual(newNotices(b,a),[]);assert.equal(channelId('news'),'sf_v2_news');});
