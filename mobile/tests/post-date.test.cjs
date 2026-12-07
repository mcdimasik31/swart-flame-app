const test=require('node:test');const assert=require('node:assert/strict');
const {parsePostDate,formatPostDate,dateDigits,timeDigits}=require('../src/postDate.ts');
test('Russian date and time from publication form',()=>{assert.equal(parsePostDate('07.12.2026|20:30'),'2026-12-07T17:30:00.000Z');assert.equal(formatPostDate('2026-12-07T17:30:00.000Z'),'07.12.2026|20:30');});
test('empty optional date and invalid dates',()=>{assert.equal(parsePostDate(''),null);assert.equal(parsePostDate('|'),null);for(const v of ['07.12.2026|','|20:30','31.02.2026|20:30','07.12.2026|24:00','00.12.2026|20:30'])assert.throws(()=>parsePostDate(v));});
test('numeric input masks',()=>{assert.equal(dateDigits('07122026'),'07.12.2026');assert.equal(timeDigits('2030'),'20:30');});
