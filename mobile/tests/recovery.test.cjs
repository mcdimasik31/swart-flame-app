const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../src/account.ts'),'utf8');
test('recovery requires a verified email OTP and isolated temporary session',()=>{const part=src.split('export async function recoverPassword(')[1].split('const publicCache=')[0];assert.match(part,/type:'recovery'/);assert.match(part,/temporary.access_token/);assert.doesNotMatch(part,/remember\(/);assert.match(part,/scope=local/);});
test('public cache explicitly validates only public content',()=>{const part=src.split('const publicCache=')[1];assert.match(part,/studioPostSchema/);assert.match(part,/studioCatalogSchema/);assert.doesNotMatch(part,/refresh_token|access_token/);});
