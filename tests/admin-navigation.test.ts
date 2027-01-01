import test from "node:test";
import assert from "node:assert/strict";
import {adminNavigation,dashboardSection} from "../src/lib/admin-navigation";
import type {SessionPayload} from "../src/lib/auth";

const staff:SessionPayload={id:"qa",name:"Test",username:"qa",isOwner:false,canBookings:false,canSets:false,canPricing:false,canTeam:false,canSettings:false,canPortfolio:false,canQuotations:false};
const ids=(u:SessionPayload)=>adminNavigation(u).flatMap(g=>g.items.map(i=>i.id));
test("limited user has overview and account security only",()=>{
 assert.deepEqual(ids(staff),["overview","account"]);
 for(const target of ["bookings","finance","team","health","quotations","invalid"])assert.equal(dashboardSection(staff,target),"overview");
});
test("booking permission retains all booking-related workflows, not owner controls",()=>{
 const u={...staff,canBookings:true};
 for(const id of ["bookings","agenda","availability","waitlist","crm","jobs","hours","finance"])assert.ok(ids(u).some(x=>x===id));
 assert.equal(dashboardSection(u,"finance"),"finance");
 for(const target of ["health","reports","activity","team","pricing","deposit","portfolio","conversions"])assert.equal(dashboardSection(u,target),"overview");
});
test("owner sections and separate page links preserve original permission boundaries",()=>{
 const owner={...staff,isOwner:true};
 assert.ok(ids(owner).includes("health"));
 assert.ok(ids(owner).includes("quotations"));
 assert.ok(ids(owner).includes("portfolio"));
 assert.equal(dashboardSection(owner,"quotations"),"overview");
 assert.equal(dashboardSection(owner,"account"),"overview");
 assert.equal(dashboardSection(owner,"bookings"),"overview");
});
test("all permitted sections appear once",()=>{
 const all={...staff,isOwner:true,canBookings:true,canSets:true,canPricing:true,canTeam:true,canSettings:true,canPortfolio:true,canQuotations:true};
 const list=ids(all);assert.equal(list.length,29);assert.equal(new Set(list).size,list.length);
});

test("seasonal campaign page is scoped to website settings permission",()=>{
 assert.ok(!ids(staff).includes("seasons"));
 const authorized={...staff,canSettings:true};
 assert.ok(ids(authorized).includes("seasons"));
 assert.equal(dashboardSection(authorized,"seasons"),"overview");
 assert.equal(adminNavigation(authorized).flatMap(g=>g.items).find(i=>i.id==="seasons")?.href,"/admin/seasons");
});

test("WhatsApp page follows booking and quotation permissions",()=>{
 assert.ok(!ids(staff).includes("whatsapp"));
 for(const u of [{...staff,canBookings:true},{...staff,canQuotations:true},{...staff,isOwner:true}]){
  assert.ok(ids(u).includes("whatsapp"));assert.equal(dashboardSection(u,"whatsapp"),"overview");assert.equal(adminNavigation(u).flatMap(g=>g.items).find(i=>i.id==="whatsapp")?.href,"/admin/whatsapp");
 }
});

test("AI reports are available only to the owner or team+booking managers and use a separate route",()=>{for(const u of [staff,{...staff,canBookings:true},{...staff,canTeam:true}])assert.ok(!ids(u).includes("ai"));for(const u of [{...staff,isOwner:true},{...staff,canBookings:true,canTeam:true}]){assert.equal(adminNavigation(u).flatMap(g=>g.items).find(i=>i.id==="ai")?.href,"/admin/ai");assert.equal(dashboardSection(u,"ai"),"overview")}});


test("Bulbul assignments appear to booking and quotation staff, not unrelated accounts",()=>{assert.ok(!ids(staff).includes("bulbul"));for(const u of [{...staff,canBookings:true},{...staff,canQuotations:true},{...staff,isOwner:true}]){assert.equal(adminNavigation(u).flatMap(g=>g.items).find(i=>i.id==="bulbul")?.href,"/admin/bulbul");assert.equal(dashboardSection(u,"bulbul"),"overview")}});
