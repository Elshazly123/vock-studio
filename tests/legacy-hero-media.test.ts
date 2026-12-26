import assert from "node:assert/strict";
import {test} from "node:test";
import {decodePublicHero,legacyHeroMediaPath,publicHeroImagePaths,parseLegacyHeroRequest,isLegacyHeroMediaPath} from "../src/lib/legacy-hero-media";
import {canCachePublicPayload} from "../src/lib/public-cache-policy";
const image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l8sAAAAASUVORK5CYII=";
test("legacy public hero paths preserve order, original bytes, deduplication and cache eligibility",()=>{
 const paths=publicHeroImagePaths(JSON.stringify([null,image,"/images/hero/scene-1.jpg",image]));
 assert.equal(paths.length,3);assert.equal(paths[0],paths[2]);assert.equal(paths[1],"/images/hero/scene-1.jpg");
 assert.ok(isLegacyHeroMediaPath(paths[0]));assert.ok(canCachePublicPayload(paths));assert.ok(!paths[0].includes("base64"));
 const [, , ,frame,version]=paths[0].split("/");
 const parsed=parseLegacyHeroRequest(frame,version);assert.ok(parsed);assert.equal(parsed.index,1);
 const result=decodePublicHero(image,parsed.index,parsed.version);assert.equal(result?.mime,"image/png");
 assert.equal(result?.bytes.toString("base64"),image.split(",")[1]);
});
test("rejects stale versions, malformed paths, invalid base64 and disguised HTML/SVG",()=>{
 const version=legacyHeroMediaPath(image,0)!.split("/").at(-1)!;
 assert.equal(decodePublicHero(image,0,"a".repeat(64)),null);
 assert.equal(decodePublicHero("data:image/png;base64,PGh0bWw+",0,version),null);
 const fake="data:image/png;base64,PGh0bWw+";
 assert.equal(decodePublicHero(fake,0,legacyHeroMediaPath(fake,0)!.split("/").at(-1)!),null);
 assert.equal(legacyHeroMediaPath("data:image/svg+xml;base64,AAAA",0),null);
 assert.equal(parseLegacyHeroRequest("../1",version),null);
 assert.equal(parseLegacyHeroRequest("01",version),null);
 assert.equal(parseLegacyHeroRequest("1","x"),null);
 assert.deepEqual(publicHeroImagePaths("{invalid"),[]);
});
