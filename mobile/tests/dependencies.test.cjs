const test=require('node:test');
const assert=require('node:assert/strict');
const {resolveDependencies,names}=require('../scripts/resolve-deps.cjs');
const matrix=()=>({...Object.fromEntries(names.map(n=>[n,'1.2.3'])),'expo-asset':'~57.0.22','expo-constants':'~57.0.25'});
const pkg={dependencies:{expo:'57.0.34',react:'19.2.3','lucide-react-native':'0.544.0'},overrides:{'expo-asset':'$expo-asset','expo-constants':'$expo-constants'}};
test('uses literal matching overrides instead of npm references',()=>{const r=resolveDependencies(pkg,matrix());for(const name of ['expo-asset','expo-constants']){assert.equal(r.overrides[name],r.dependencies[name]);assert.ok(!r.overrides[name].startsWith('$'));}});
test('rejects native modules from the wrong SDK',()=>assert.throws(()=>resolveDependencies(pkg,{...matrix(),'expo-asset':'~58.0.21'}),/Unexpected SDK/));
test('rejects missing native modules before installing',()=>{const m=matrix();delete m['expo-constants'];assert.throws(()=>resolveDependencies(pkg,m),/Missing Expo SDK dependency/);});
test('preserves React and Lucide',()=>{const r=resolveDependencies(pkg,matrix());assert.equal(r.dependencies.react,'19.2.3');assert.equal(r.dependencies['lucide-react-native'],'0.544.0');});
test('resolution is deterministic and idempotent',()=>{const r=resolveDependencies(pkg,matrix());assert.deepEqual(resolveDependencies(r,matrix()),r);});

test('selects TypeScript 6.0.3 for SDK 57 even when absent from native matrix',()=>{const r=resolveDependencies({...pkg,devDependencies:{typescript:'~5.9.2'}},matrix());assert.equal(r.devDependencies.typescript,'~6.0.3');});
test('uses SDK development tool versions when present',()=>{const r=resolveDependencies(pkg,{...matrix(),typescript:'~6.0.3','@types/react':'~19.2.0'});assert.equal(r.devDependencies.typescript,'~6.0.3');assert.equal(r.devDependencies['@types/react'],'~19.2.0');});
