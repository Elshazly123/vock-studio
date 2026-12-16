import assert from "node:assert/strict";
import {test} from "node:test";
import {adminHostAllowed,isPrivateAdminPath,customerOrigin,ADMIN_ORIGIN,PUBLIC_ORIGIN} from "../src/lib/admin-host";
import {accountEmailConfig} from "../src/lib/account-email";
test("production admin accepts only its exact dedicated host",()=>{
 for(const host of ["vockstudio.com","www.vockstudio.com","vock-studio-xqfk.vercel.app","manage.vockstudio.com.evil.example",null])assert.equal(adminHostAllowed(host,"production"),false);
 assert.equal(adminHostAllowed("manage.vockstudio.com","production"),true);
 assert.equal(adminHostAllowed("localhost:3080","preview"),true);
});
test("administration paths include encoded prefixes and uploads but not public media",()=>{
 for(const path of ["/admin","/admin/login","/admin/bookings/export","/%61dmin","/portfolio/upload/x"])assert(isPrivateAdminPath(path));
 for(const path of ["/","/portfolio","/portfolio/media/x","/book/abc","/quote/abc"])assert(!isPrivateAdminPath(path));
 assert.equal(customerOrigin(ADMIN_ORIGIN),PUBLIC_ORIGIN);
});
test("live account links use the management domain without altering preview email",()=>{
 const config=accountEmailConfig("qa@example.test",{ACCOUNT_EMAIL_MODE:"live",VERCEL_ENV:"production",NODE_ENV:"production",ACCOUNT_EMAIL_API_KEY:"synthetic",ACCOUNT_EMAIL_FROM:"qa@example.test",ACCOUNT_RECOVERY_ORIGIN:PUBLIC_ORIGIN});
 assert.equal(config?.origin,ADMIN_ORIGIN);
});
