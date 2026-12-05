const test=require('node:test');
const assert=require('node:assert/strict');
const {rankFor}=require('../src/ranks.ts');
test('visit thresholds',()=>{for(const n of [1,5,10,20,50])assert.equal(rankFor(n).rank.min,n);assert.equal(rankFor(0).level,1);assert.equal(rankFor(49).rank.min,20);assert.equal(rankFor(999).rank.min,50);assert.equal(rankFor(50).progress,1);});
test('activity cannot grant admin',()=>assert.ok(!rankFor(100000).rank.name.includes('Творитель')));
