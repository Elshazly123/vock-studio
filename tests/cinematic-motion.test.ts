import assert from "node:assert/strict";
import {test} from "node:test";
import {filmstripLayout,filmstripReady,heroMotionEnabled,hoverVideoUrl,canAnimatePointer,MAX_HOVER_VIDEO_BYTES} from "../src/lib/cinematic-motion";

test("filmstrip has identical halves, consistent panel widths and constant speed per photo",()=>{
 assert.deepEqual(filmstripLayout(6,true),{desktopWidth:"200%",compactWidth:"400%",columns:12,compactColumns:3,duration:"19.2s"});
 assert.equal(filmstripLayout(3,true).compactWidth,"200%");
 assert.equal(filmstripLayout(2,false).desktopWidth,"100%");
 assert.equal(filmstripLayout(0,false).columns,1);
});
test("filmstrip only moves when every unique image is loaded",()=>{
 assert.equal(filmstripReady(6,new Set([0,1,2])),false);
 assert.equal(filmstripReady(6,new Set([0,1,2,3,4,5])),true);
 assert.equal(filmstripReady(1,new Set([0])),false);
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

test("respect system motion defaults but permit an explicit, persistent user choice",()=>{
 assert.equal(heroMotionEnabled("system",false),false);
 assert.equal(heroMotionEnabled("system",true),true);
 assert.equal(heroMotionEnabled("on",false),true);
 assert.equal(heroMotionEnabled("off",true),false);
 assert.equal(heroMotionEnabled("off",false),false);
});
