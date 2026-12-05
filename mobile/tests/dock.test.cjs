const test=require('node:test');
const assert=require('node:assert/strict');
const {dockPath,dockBottomInset,DOCK_HEIGHT,ORB_TOP,ORB_SIZE,LABEL_TOP}=require('../src/dockGeometry.ts');
test('dock ends at full screen width and height',()=>assert.match(dockPath(360,118),/H360 V118 H0 Z$/));
test('button and label stay above system navigation',()=>{assert.ok(ORB_TOP+ORB_SIZE<LABEL_TOP);assert.ok(LABEL_TOP+20<=DOCK_HEIGHT);assert.equal(dockBottomInset(0,true),24);assert.equal(dockBottomInset(34,true),34);});
