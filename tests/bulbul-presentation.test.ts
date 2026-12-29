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
