const test=require('node:test');
const assert=require('node:assert/strict');
const {parseApiError,friendlyError,ConnectionError}=require('../src/authErrors.ts');
test('SMTP errors explain email delivery failure',()=>assert.match(friendlyError(parseApiError(500,{msg:'Error sending confirmation email'},'signup')),/SMTP/));
test('database trigger errors are distinguished',()=>assert.match(friendlyError(parseApiError(500,{msg:'Database error saving new user'},'signup')),/профиль/));
test('email confirmation and limits are specific',()=>{assert.match(friendlyError(parseApiError(400,{error_code:'email_not_confirmed'},'token')),/подтвердите/);assert.match(friendlyError(parseApiError(429,{code:'over_email_send_rate_limit'},'signup')),/лимит/);});
test('network and timeout are distinct',()=>{assert.match(friendlyError(new ConnectionError('timeout')),/Тайм-аут/);assert.match(friendlyError(new ConnectionError('network')),/соединения/);});
test('raw messages and personal data are not displayed',()=>assert.ok(!friendlyError(parseApiError(500,{msg:'private@example.com secret-token'},'signup')).includes('private@example.com')));
