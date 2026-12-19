import test from "node:test";
import assert from "node:assert/strict";
import {normalizeInstagramPostUrl,instagramProfile,instagramPostType,decodeInstagramLinks,decodeInstagramCovers,instagramCards,validInstagramCover,INITIAL_INSTAGRAM_COVERS} from "../src/lib/instagram-showcase";
test("Instagram links are canonicalized and tracking removed",()=>{
 assert.equal(normalizeInstagramPostUrl("https://instagram.com/reel/DemkhTJEWQO/?utm_source=ig_web_copy_link"),"https://www.instagram.com/reel/DemkhTJEWQO/");
 assert.equal(normalizeInstagramPostUrl("https://www.instagram.com/reels/ABC123/"),"https://www.instagram.com/reel/ABC123/");
 assert.equal(normalizeInstagramPostUrl("https://www.instagram.com/p/ABC123/"),"https://www.instagram.com/p/ABC123/");
 assert.equal(instagramPostType("https://www.instagram.com/reel/ABC123/"),"video");
});
test("unsafe or non-post Instagram links are not embedded",()=>{
 for(const input of ["http://instagram.com/p/ABC123/","https://www.instagram.com.evil.test/p/ABC123/","https://x@www.instagram.com/p/ABC123/","https://www.instagram.com:444/p/ABC123/","https://www.instagram.com/accounts/login/","javascript:alert(1)","https://www.instagram.com/p/ABC123/embed/"])assert.equal(normalizeInstagramPostUrl(input),null);
 assert.equal(instagramProfile("https://instagram.com/vock.studio/?igsh=tracking"),"https://www.instagram.com/vock.studio/");
 assert.equal(instagramProfile("https://instagram.com/reel/ABC123/"),null);
});
test("legacy links retain order and covers attach only to exact canonical posts",()=>{
 const post="https://www.instagram.com/p/ABC123/",reel="https://www.instagram.com/reel/DEF456/";
 const cover="/catalog-media/"+"a".repeat(64)+".jpg";
 const urls=decodeInstagramLinks(JSON.stringify([post,reel+"?utm_source=test",post,"https://evil.test/"]));
 assert.deepEqual(urls,[post,reel]);
 const covers=decodeInstagramCovers(JSON.stringify([{url:post,cover},{url:reel,cover:"https://evil.test/1.jpg"}]));
 assert.deepEqual(instagramCards(urls,covers),[{url:post,cover},{url:reel,cover:null}]);
 assert.equal(validInstagramCover("data:image/svg+xml,<svg>"),false);
 assert.equal(validInstagramCover("data:image/jpeg;base64,"+"A".repeat(170000)),false);
 assert.equal(instagramCards(urls,covers,1).length,1);
});

test("original VOCK covers map only to their own post and survive saving",()=>{
 const covers=decodeInstagramCovers(JSON.stringify(INITIAL_INSTAGRAM_COVERS));
 assert.equal(covers.length,3);
 assert.deepEqual(instagramCards(covers.map(c=>c.url).reverse(),covers),[...covers].reverse());
 assert.equal(validInstagramCover("/images/instagram/unknown.jpg"),false);
});
