import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
import {validateRehearsal} from "./preflight.mjs";
validateRehearsal(process.env);
let password="";
for await(const chunk of process.stdin){password+=chunk;if(password.length>65)throw Error("Invalid synthetic password");}
password=password.trim();
if(!/^[a-f0-9]{64}$/.test(password))throw Error("Invalid synthetic password");
const db=new PrismaClient();
try{
 if(await db.teamMember.count()!==0)throw Error("Refusing to change existing accounts");
 await db.teamMember.create({data:{id:"qa-owner",name:"Rehearsal owner",username:"qa-owner",passwordHash:await bcrypt.hash(password,10),isOwner:true,canBookings:true,canSets:true,canPricing:true,canTeam:true,canSettings:true,canPortfolio:true}});
 await db.teamMember.create({data:{id:"qa-staff",name:"Rehearsal staff",username:"qa-staff",passwordHash:await bcrypt.hash(password,10),isOwner:false,canBookings:true,canSettings:true}});
 console.log("Synthetic QA owner and staff created.");
}catch{console.error("Synthetic owner setup failed.");process.exitCode=1;}
finally{await db.$disconnect();}
