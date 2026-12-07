import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldEmail,pushPayload} from './deliver.mjs';
const now=Date.parse('2026-12-05T12:00:00Z');
const n={id:'id',email:'example@example.com',kind:'news',device_token:'token',push_state:'sent',created_at:'2026-12-05T11:40:00Z',acknowledged_at:null,email_attempt_at:null};
test('no immediate fallback for accepted push',()=>assert.equal(shouldEmail(n,now),false));
test('fallback after 30 minutes without acknowledgment',()=>assert.equal(shouldEmail({...n,created_at:'2026-12-05T11:29:00Z'},now),true));
test('known push failure uses email',()=>assert.equal(shouldEmail({...n,push_state:'failed'},now),true));
test('opt-out or acknowledged prevents email',()=>{assert.equal(shouldEmail({...n,email:null,push_state:'failed'},now),false);assert.equal(shouldEmail({...n,acknowledged_at:'yes',push_state:'failed'},now),false);});
test('recent attempt waits and push is generic',()=>{assert.equal(shouldEmail({...n,push_state:'failed',email_attempt_at:'2026-12-05T11:59:00Z'},now),false);assert.equal(pushPayload({...n,body:'private'}).data.notificationId,'id');assert.ok(!pushPayload({...n,body:'private'}).body.includes('private'));});

test('already sent email never repeats',()=>assert.equal(shouldEmail({...n,push_state:'failed',email_sent_at:'2026-12-05T11:50:00Z'},now),false));

test('new sound channel only for compatible devices',()=>{assert.equal(pushPayload(n).channelId,'news');assert.equal(pushPayload({...n,sound_version:2}).channelId,'sf_v2_news');});

test('public post push has bounded title, image and high priority',()=>{const p=pushPayload({...n,public_post_title:'Новости',public_post_body:'Обновление',public_post_image:'https://example.com/photo.png'});assert.equal(p.title,'Новости');assert.equal(p.body,'Обновление');assert.equal(p.priority,'high');assert.deepEqual(p.richContent,{image:'https://example.com/photo.png'});});
test('private content and non-HTTPS images never leak into push',()=>{assert.equal(pushPayload({...n,title:'private',public_post_image:'https://example.com/a.png'}).richContent,undefined);assert.equal(pushPayload({...n,public_post_title:'Public',public_post_image:'http://example.com/a.png'}).richContent,undefined);});
