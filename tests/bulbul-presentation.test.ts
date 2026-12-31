import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(p,"utf8");
test("shared mascot is a small self-hosted WebP, and decorative imagery has no extra accessible label",()=>{
 const image=readFileSync("public/mascots/bulbul.webp");
 assert.equal(image.toString("ascii",0,4),"RIFF");assert.equal(image.toString("ascii",8,12),"WEBP");assert.ok(image.length<80_000);
 const avatar=read("src/components/BulbulAvatar.tsx");assert.match(avatar,/src="\/mascots\/bulbul\.webp"/);assert.match(avatar,/alt=""/);assert.match(avatar,/unoptimized/);
 for(const file of ["ChatWidget","AdminShell","StudioManagerPanel","BulbulOperationsPanel","SalesAssistant"])assert.match(read("src/components/"+file+".tsx"),/<BulbulAvatar\b/);
});
test("presentation preserves public and owner endpoint boundaries and gated placement",()=>{
 const chat=read("src/components/ChatWidget.tsx");
 assert.ok(chat.includes('owner?"/admin/ai/chat":"/api/assistant/chat"'));
 assert.ok(chat.includes('if(!open||!owner)return'));
 assert.ok(chat.includes('if(!owner&&!new URLSearchParams(location.search).has("preview"))'));
 const shell=read("src/components/AdminShell.tsx");assert.match(shell,/user\.isOwner&&<ChatWidget ar=\{ar\} owner/);
 const root=read("src/app/layout.tsx");assert.match(root,/assistantVisible&&<AssistantLink/);
 const placement=read("src/components/AssistantLink.tsx");for(const restricted of ["admin","assistant","book","quote","hours"])assert.ok(placement.includes(restricted));
});
test("motion is finite, optional and clears the mobile booking bar; input and dialog can be navigated by keyboard",()=>{
 const style=read("src/components/chat-widget.css");
 assert.match(style,/prefers-reduced-motion:reduce/);assert.match(style,/animation:none!important/);assert.doesNotMatch(style,/\binfinite\b/);
 assert.match(style,/body:has\(\.mobile-booking\) \.vock-chat:not\(\.vock-chat-owner\)/);
 assert.match(style,/body:has\(\.analytics-prompt\)/);assert.match(style,/100dvh/);
 const chat=read("src/components/ChatWidget.tsx");assert.match(chat,/role="dialog" aria-modal="false"/);assert.match(chat,/e\.key==="Escape"/);
 assert.match(chat,/restoreFocus\.current=true/);assert.match(chat,/button\.current\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(chat,/panel\.current\?\.focus\(\{preventScroll:true\}\)/);assert.match(chat,/aria-expanded=\{open\}/);
});
test("12-frame transparent sprite has bounded size and each greeting frame fits a square",()=>{
 const sprite=readFileSync("public/mascots/bulbul-wave.webp"),still=readFileSync("public/mascots/bulbul.webp");
 assert.equal(sprite.toString("ascii",0,4),"RIFF");assert.equal(sprite.toString("ascii",8,12),"WEBP");
 assert.equal(sprite.toString("ascii",12,16),"VP8X");
 const width=sprite.readUIntLE(24,3)+1,height=sprite.readUIntLE(27,3)+1;
 assert.equal(width,12*height);assert.equal(height,220);assert.ok((sprite[20]&0x10)!==0);
 assert.ok(sprite.length+still.length<130_000);
});
test("greeting loads on motion-enabled surfaces only; static fallback and state-linked gestures remain finite",()=>{
 const avatar=read("src/components/BulbulAvatar.tsx"),css=read("src/components/bulbul-avatar.css"),chat=read("src/components/ChatWidget.tsx");
 assert.match(avatar,/if\(motion!=="greet"\)return/);assert.match(avatar,/if\(media.matches\)\{setWaveReady\(false\);return\}/);
 assert.match(avatar,/asset.onerror/);assert.match(avatar,/media.removeEventListener/);assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(css,/background-size:1200% 100%/);assert.match(css,/bulbul-wave 1\.8s steps\(11,end\) 1 both/);
 assert.match(css,/visibility:visible!important/);assert.doesNotMatch(css,/\binfinite\b/);
 assert.match(chat,/className="vc-launch-mascot" motion="greet"/);
 assert.match(chat,/motion=\{busy\?"thinking":turns.length\?"reply":"still"\}/);
 assert.equal([...chat.matchAll(/<BulbulAvatar\b/g)].length,2,"mascot remains in launcher and header, not repeated per message");
});

test("compact widget keeps an accessible expand control, full details and mobile safe sizing",()=>{
 const chat=read("src/components/ChatWidget.tsx"),css=read("src/components/chat-widget.css");
 assert.match(chat,/aria-expanded=\{expanded\}/);assert.match(chat,/className="vc-more"/);
 assert.match(chat,/className="vc-privacy"/);assert.match(chat,/compactVerifiedFact/);
 assert.match(css,/55dvh/);assert.match(css,/data-expanded=true/);
 assert.match(css,/visualViewport|--vc-keyboard/);assert.match(chat,/window.visualViewport/);
});
