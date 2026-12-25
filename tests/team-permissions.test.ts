import assert from "node:assert/strict";
import {test} from "node:test";
import { canAlterTeamMember, canGrantTeamPermissions, TEAM_PERMISSION_KEYS } from "../src/lib/team-permissions";
const empty={canBookings:false,canSets:false,canPricing:false,canTeam:false,canSettings:false,canPortfolio:false,canQuotations:false};
const actor={...empty,id:"manager",isOwner:false,canTeam:true,canBookings:true};
const member={...empty,id:"staff",isOwner:false,canBookings:true};
const owner={...actor,id:"owner",isOwner:true};

test("delegated team managers can grant only permissions they hold",()=>{
 assert(canGrantTeamPermissions(actor,member));
 for(const key of TEAM_PERMISSION_KEYS.filter(k=>!actor[k]))assert(!canGrantTeamPermissions(actor,{...member,[key]:true}));
 assert(!canGrantTeamPermissions({...actor,canTeam:false},member));
 assert(canGrantTeamPermissions(owner,{...member,canPricing:true}));
});

test("owner, self, and more privileged members cannot be edited by delegated managers",()=>{
 assert(canAlterTeamMember(actor,member,"canBookings"));
 assert(!canAlterTeamMember(actor,member,"canPricing"));
 assert(!canAlterTeamMember(actor,{...member,canPricing:true}));
 assert(!canAlterTeamMember(actor,owner));
 assert(!canAlterTeamMember(actor,{...member,id:actor.id}));
 assert(!canAlterTeamMember({...actor,canTeam:false},member));
 assert(canAlterTeamMember(owner,{...member,canPricing:true},"canPricing"));
 assert(!canAlterTeamMember(owner,{...member,isOwner:true}));
});
