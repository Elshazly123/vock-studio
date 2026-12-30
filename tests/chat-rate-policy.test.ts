import assert from "node:assert/strict";
import {test} from "node:test";
import {CHAT_REQUEST_LIMITS,takeChatAllowance,retryAfterWindow} from "../src/lib/chat-rate-policy";
const fake=()=>{
 const hits=new Map<string,number>();
 const take=async(scope:string,key:string,max:number)=>{const k=scope+":"+key,n=hits.get(k)??0;if(n>=max)return false;hits.set(k,n+1);return true};
 return {hits,limits:{ip:(s:string,m:number)=>take(s,"ip",m),key:(s:string,k:string,m:number)=>take(s,k,m)}};
};
test("ten social/local turns don't use the data quota; the customer still gets eight data checks",async()=>{
 const {hits,limits}=fake();
 for(let i=0;i<10;i++)assert.equal(await takeChatAllowance(null,"total",limits),true);
 assert.equal(hits.get("chat-customer:ip"),undefined);
 for(let i=0;i<8;i++){assert.equal(await takeChatAllowance(null,"total",limits),true);assert.equal(await takeChatAllowance(null,"data",limits),true)}
 assert.equal(await takeChatAllowance(null,"total",limits),true);
 assert.equal(await takeChatAllowance(null,"data",limits),false);
 assert.equal(await takeChatAllowance(null,"total",limits),true);
 for(let i=20;i<CHAT_REQUEST_LIMITS.customer.totalIp;i++)assert.equal(await takeChatAllowance(null,"total",limits),true);
 assert.equal(await takeChatAllowance(null,"total",limits),false);
});
test("owner and global data caps are unchanged, hard retry window is bounded",async()=>{
 const {hits,limits}=fake();
 for(let i=0;i<12;i++){assert.equal(await takeChatAllowance("owner","total",limits),true);assert.equal(await takeChatAllowance("owner","data",limits),true)}
 assert.equal(await takeChatAllowance("owner","data",limits),false);
 assert.equal(await takeChatAllowance("owner","total",limits),true);
 assert.equal(hits.get("chat-owner:owner"),12);
 assert.equal(CHAT_REQUEST_LIMITS.customer.dataGlobal,60);
 assert.equal(retryAfterWindow(new Date(0),900000),900);
 assert.equal(retryAfterWindow(new Date(899999),900000),1);
});
