import test from "node:test";
import assert from "node:assert/strict";
import {packageQuery,clock} from "../src/lib/package-choice";
test("package carries only category and hours, never a client price",()=>{
 assert.equal(packageQuery("location-1",1),"?categoryId=location-1&hours=1");
 for(const v of [0,25,40,-1,"2&price=1",["1"],undefined])assert.equal(packageQuery("abc",v),"");
 assert.equal(packageQuery("abc?price=0",2),"");
});
test("session end labels show the day boundary",()=>{
 assert.equal(clock("18:00",true),"6:00 م");
 assert.equal(clock("22:00",true,2),"12:00 ص (اليوم التالي)");
 assert.equal(clock("22:00",false,4),"02:00 (+1 day)");
});
