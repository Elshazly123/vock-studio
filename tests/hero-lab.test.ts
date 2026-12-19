import assert from "node:assert/strict";
import {test} from "node:test";
import {heroLabPhotos,heroLabCatalogPhotos,HERO_LAB_MODES} from "../src/lib/hero-lab";

test("hero design lab favors unique authentic catalog photos with a seven-image budget",()=>{
 assert.deepEqual(heroLabPhotos(["a","b","a","c","d","e"],["promo"]),["a","b","c","d","e"]);
 assert.deepEqual(heroLabPhotos(["a"],["a","b","c","d","e"]),["a","b","c","d","e"]);
 assert.deepEqual(heroLabPhotos([],[]),[]);
 assert.equal(new Set(HERO_LAB_MODES).size,4);
});

test("hero begins with the warm furnished sets without changing catalogue sorting",()=>{
 const source=[{slug:"white-studio",images:["white"]},{slug:"green-podcast",images:["green"]},{slug:"classic-library",images:["classic"]}];
 assert.deepEqual(heroLabCatalogPhotos(source),["classic","green","white"]);
 assert.equal(source[0].slug,"white-studio");
});
