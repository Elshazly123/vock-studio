import assert from "node:assert/strict";
import {test} from "node:test";
import {depthPanel,depthPanelCount,depthEdge} from "../src/lib/hero-depth";
test("depth gallery is symmetric, recedes centrally, and has continuous ordered edges",()=>{
 const l=depthEdge(0,1200,300),c=depthEdge(.5,1200,300),r=depthEdge(1,1200,300);
 assert.ok(l.x<c.x&&c.x<r.x);
 assert.ok(l.height>c.height*4);
 assert.equal(l.height,r.height);
 for(let i=0;i<12;i++)assert.ok(depthEdge(i/12,1200,300).x<depthEdge((i+1)/12,1200,300).x);
});
test("depth matrices map exact corners and loop without position jumps",()=>{
 const count=depthPanelCount(7);
 assert.equal(count,21);
 for(const w of [390,1280])for(let i=0;i<count;i++){
  const a=depthPanel(i,.37,count,w,300),b=depthPanel(i,.37+count,count,w,300);
  assert.equal(a.visible,b.visible);
  if(!a.visible)continue;
  const m=a.matrix.slice(9,-1).split(",").map(Number);
  assert.equal(m.length,16);assert.ok(m.every(Number.isFinite));
  const calc=(x:number,y:number)=>[(m[0]*x+m[4]*y+m[12])/(m[3]*x+1),(m[1]*x+m[5]*y+m[13])/(m[3]*x+1)];
  const actual=[...calc(0,0),...calc(240,0),...calc(240,280),...calc(0,280)];
  actual.forEach((v,j)=>assert.ok(Math.abs(v-a.corners[j])<.01));
  a.corners.forEach((v,j)=>assert.ok(Math.abs(v-b.corners[j])<.001));
 }
});
