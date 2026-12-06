const test=require('node:test');const assert=require('node:assert/strict');
const {parseUpdate,productionId}=require('../src/updateManifest.ts');
const valid={packageId:productionId,version:'1.0.0',versionCode:19,apkUrl:'https://github.com/mcdimasik31/swart-flame-app/releases/download/v1.0.0-19/Swart-Flame-1.0.0.apk',sha256:'a'.repeat(64),notes:'Тест'};
test('only newer production versions from exact official URL',()=>{assert.deepEqual(parseUpdate(valid,productionId,18),valid);assert.equal(parseUpdate(valid,productionId+'.debug',18),null);assert.equal(parseUpdate(valid,productionId,19),null);assert.equal(parseUpdate({...valid,apkUrl:'https://example.com/a.apk'},productionId,18),null);assert.equal(parseUpdate({...valid,sha256:'x'},productionId,18),null);});
