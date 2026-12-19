import assert from "node:assert/strict";
import {test} from "node:test";
import {DEFAULT_HERO_MOTION,heroMotionSchema,decodeHeroMotion,selectHeroMedia} from "../src/lib/hero-motion-settings";
import {depthEdge} from "../src/lib/hero-depth";
test("hero settings persist validated compact JSON and reject invalid ranges",()=>{
 assert.deepEqual(decodeHeroMotion(JSON.stringify(DEFAULT_HERO_MOTION)),DEFAULT_HERO_MOTION);
 assert.equal(decodeHeroMotion("[]"),null);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,speed:20}).success,false);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,mode:"unknown"}).success,false);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,depth:0}).success,false);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,unsafe:"x"}).success,false);
});
test("custom media order is honored, deduplicated and bounded",()=>{
 assert.deepEqual(selectHeroMedia({...DEFAULT_HERO_MOTION,source:"custom"},["a","b","c"],["c","d","d"]),["c","d","a","b"]);
 assert.deepEqual(selectHeroMedia(DEFAULT_HERO_MOTION,["a","b"],["c"]),["a","b","c"]);
 assert.equal(selectHeroMedia(DEFAULT_HERO_MOTION,["1","2","3","4","5","6","7","8"],[]).length,7);
});
test("stronger depth shrinks the center without shifting the outer edge",()=>{
 assert.ok(depthEdge(.5,1200,300,1.25).height<depthEdge(.5,1200,300,.75).height);
 assert.ok(Math.abs(depthEdge(0,1200,300,1.25).height-depthEdge(0,1200,300,.75).height)<.001);
});

test("legacy hero settings retain their choices and receive atmosphere defaults",()=>{
 const {background,backgroundIntensity,backgroundMotion,...legacy}=DEFAULT_HERO_MOTION;
 const saved=decodeHeroMotion(JSON.stringify({...legacy,speed:1.2,mode:"editorial"}));
 assert.equal(saved?.speed,1.2);assert.equal(saved?.mode,"editorial");assert.equal(saved?.background,"ambient");assert.equal(saved?.backgroundIntensity,.65);assert.equal(saved?.backgroundMotion,true);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,background:"invalid"}).success,false);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,backgroundIntensity:1.2}).success,false);
 assert.equal(heroMotionSchema.safeParse({...DEFAULT_HERO_MOTION,backgroundMotion:"yes"}).success,false);
});
