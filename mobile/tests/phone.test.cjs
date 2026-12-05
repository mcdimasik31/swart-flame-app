const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizePhone,phoneFromNational,callingCode,splitPhone,digitsOnly}=require('../src/phone.ts');
test('Russian phone without prefix input',()=>assert.equal(phoneFromNational('RU','9123456789'),'+79123456789'));
test('country codes and shared prefixes',()=>{assert.equal(callingCode('KZ'),'+7');assert.equal(callingCode('DE'),'+49');assert.equal(splitPhone('+79123456789').country,'RU');});
test('international formatting and invalid length',()=>{assert.equal(normalizePhone('+7 (912) 345-67-89'),'+79123456789');assert.equal(normalizePhone('+7912'),null);assert.equal(digitsOnly('12-34a'),'1234');});
