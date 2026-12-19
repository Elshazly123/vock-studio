import assert from "node:assert/strict";
import {test} from "node:test";
import {heroPlaybackEnabled,heroImagesReady} from "../src/lib/hero-motion-runtime";
test("normal autoplay, reduced-motion user preference, and explicit accessible controls",()=>{
 assert.equal(heroPlaybackEnabled("system",true,true,false),true);
 assert.equal(heroPlaybackEnabled("system",false,true,false),false);
 assert.equal(heroPlaybackEnabled("system",true,false,false),false);
 assert.equal(heroPlaybackEnabled("on",false,true,false),true);
 assert.equal(heroPlaybackEnabled("system",false,true,true),true);
 assert.equal(heroPlaybackEnabled("off",true,true,true),false);
});
test("depth movement is not blocked by one or more late images",()=>{
 assert.equal(heroImagesReady("depth",7,2,true),true);
 assert.equal(heroImagesReady("depth",7,6,true),true);
 assert.equal(heroImagesReady("depth",7,1,true),false);
 assert.equal(heroImagesReady("depth",1,1,true),false);
 assert.equal(heroImagesReady("cinematic",3,2,true),false);
 assert.equal(heroImagesReady("editorial",3,3,false),false);
 assert.equal(heroImagesReady("editorial",3,3,true),true);
});
