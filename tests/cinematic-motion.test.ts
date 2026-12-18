import assert from "node:assert/strict";
import {test} from "node:test";
import {alternateHeroFrames,isAlternateReady,hoverVideoUrl,canAnimatePointer,MAX_HOVER_VIDEO_BYTES} from "../src/lib/cinematic-motion";

test("cinematic alternate preserves all original images while changing the mobile view",()=>{
 const original=[1,2,3,4,5,6];
 assert.deepEqual(alternateHeroFrames(original),[4,5,6,1,2,3]);
 assert.deepEqual(original,[1,2,3,4,5,6]);
 assert.deepEqual(alternateHeroFrames([1]),[1]);
 assert.deepEqual(alternateHeroFrames([]),[]);
});
test("crossfade never starts before the visible alternate images are ready",()=>{
 assert.equal(isAlternateReady(6,new Set([0,1,2]),true),true);
 assert.equal(isAlternateReady(6,new Set([0,1,2]),false),false);
 assert.equal(isAlternateReady(6,new Set([0,1,2,3,4,5]),false),true);
 assert.equal(isAlternateReady(6,new Set([0,2,3]),true),false);
});
test("hover video uses only small explicitly hosted portfolio assets",()=>{
 const asset={id:"first",expectedBytes:MAX_HOVER_VIDEO_BYTES};
 const source={provider:"hosted",url:"/portfolio/media/first"};
 assert.equal(hoverVideoUrl(asset,source),source.url);
 assert.equal(hoverVideoUrl({...asset,expectedBytes:MAX_HOVER_VIDEO_BYTES+1},source),null);
 assert.equal(hoverVideoUrl({...asset,expectedBytes:0},source),null);
 assert.equal(hoverVideoUrl(undefined,source),null);
 assert.equal(hoverVideoUrl(asset,{provider:"youtube",url:"https://youtube.com/video"}),null);
 assert.equal(hoverVideoUrl(asset,{provider:"hosted",url:"https://another.example/video.mp4"}),null);
});
test("pointer motion observes touch, reduced motion, slow connections and data saver",()=>{
 assert.equal(canAnimatePointer(true,false,false,"4g"),true);
 assert.equal(canAnimatePointer(false,false,false),false);
 assert.equal(canAnimatePointer(true,true,false),false);
 assert.equal(canAnimatePointer(true,false,true),false);
 assert.equal(canAnimatePointer(true,false,false,"3g"),false);
});
