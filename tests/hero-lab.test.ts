import assert from "node:assert/strict";
import {test} from "node:test";
import {heroLabPhotos,HERO_LAB_MODES} from "../src/lib/hero-lab";

test("hero design lab favors unique authentic catalog photos with a four-image budget",()=>{
 assert.deepEqual(heroLabPhotos(["a","b","a","c","d","e"],["promo"]),["a","b","c","d"]);
 assert.deepEqual(heroLabPhotos(["a"],["a","b","c","d","e"]),["a","b","c","d"]);
 assert.deepEqual(heroLabPhotos([],[]),[]);
 assert.equal(new Set(HERO_LAB_MODES).size,3);
});
