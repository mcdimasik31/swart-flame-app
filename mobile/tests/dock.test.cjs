const test=require('node:test');
const assert=require('node:assert/strict');
const {dockPath,dockBottomInset,DOCK_HEIGHT,DOCK_SHOULDER_TOP,DOCK_OVERLAP,ORB_TOP,ORB_SIZE,LABEL_TOP}=require('../src/dockGeometry.ts');
test('dock ends at full screen width and height',()=>assert.match(dockPath(360,118),/H360 V118 H0 Z$/));
test('button and label stay above system navigation',()=>{assert.ok(ORB_TOP+ORB_SIZE<LABEL_TOP);assert.ok(LABEL_TOP+20<=DOCK_HEIGHT);assert.equal(dockBottomInset(0,true),24);assert.equal(dockBottomInset(34,true),34);});

test('original dock geometry and button positions are preserved',()=>{assert.equal(DOCK_HEIGHT,94);assert.equal(ORB_SIZE,48);assert.equal(ORB_TOP,3);assert.equal(LABEL_TOP,66);assert.equal(dockPath(360,118),'M0 29 H125 C140 29 144 36 151 45 C160 57 170 58 180 58 C190 58 200 57 209 45 C216 36 220 29 235 29 H360 V118 H0 Z');});
test('transparent area overlaps content instead of reserving a blank strip',()=>{assert.equal(DOCK_OVERLAP,DOCK_SHOULDER_TOP);assert.equal(DOCK_OVERLAP,29);const fs=require('node:fs');const source=fs.readFileSync(require('node:path').join(__dirname,'../src/BottomMenu.tsx'),'utf8');assert.match(source,/marginTop:-DOCK_OVERLAP/);assert.match(source,/backgroundColor:'transparent'/);assert.match(source,/pointerEvents="box-none"/);});
