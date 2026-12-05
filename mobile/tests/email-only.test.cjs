const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
test('registration sends no phone metadata',()=>{assert.match(src('account.ts'),/register\(email:string,password:string,name:string\)/);assert.doesNotMatch(src('account.ts'),/registration_phone|phone_change|requestPhoneCode/);});
test('account screen uses email and toast, not SMS',()=>{assert.doesNotMatch(src('AccountScreen.tsx'),/PhoneField|SMS|normalizePhone/);assert.match(src('AccountScreen.tsx'),/resendConfirmation/);assert.match(src('AccountScreen.tsx'),/useToast/);});
