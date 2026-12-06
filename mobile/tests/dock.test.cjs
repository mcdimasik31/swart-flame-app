const test=require('node:test');
const assert=require('node:assert/strict');
const {dockPath,dockBottomInset,DOCK_HEIGHT,ORB_TOP,ORB_SIZE,LABEL_TOP,DOCK_NOTCH_DEPTH}=require('../src/dockGeometry.ts');
test('dock ends at full screen width and height',()=>assert.match(dockPath(360,118),/H360 V118 H0 Z$/));
test('button and label stay above system navigation',()=>{assert.ok(ORB_TOP+ORB_SIZE<LABEL_TOP);assert.ok(LABEL_TOP+20<=DOCK_HEIGHT);assert.equal(dockBottomInset(0,true),24);assert.equal(dockBottomInset(34,true),34);});

test('black shoulders start at the top edge, with only a symmetric central notch',()=>{for(const width of [320,360,411,600,840]){const c=width/2,p=dockPath(width,DOCK_HEIGHT+24);assert.ok(p.startsWith('M0 0 H'+(c-55)+' C'));assert.ok(p.includes(' '+(c+55)+' 0 H'+width+' V'));assert.ok(p.includes(' '+c+' '+DOCK_NOTCH_DEPTH+' C'));assert.ok(ORB_TOP+ORB_SIZE<DOCK_NOTCH_DEPTH);assert.ok(DOCK_NOTCH_DEPTH<LABEL_TOP);}});
test('dock has no rectangular gray spacer or overlay',()=>{const fs=require('node:fs');const source=fs.readFileSync(require('node:path').join(__dirname,'../src/BottomMenu.tsx'),'utf8');assert.doesNotMatch(source,/top:60/);assert.match(source,/pointerEvents="box-none"/);assert.match(source,/fill="#000"/);});
