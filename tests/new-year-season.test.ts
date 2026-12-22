import assert from "node:assert/strict";
import test from "node:test";
import {NEW_YEAR_2027_START,NEW_YEAR_2027_END,newYear2027Active} from "../src/lib/new-year-season";
test("new year activates exactly at Cairo midnight and includes January 3 only",()=>{
 assert.equal(newYear2027Active(NEW_YEAR_2027_START-1),false);
 assert.equal(newYear2027Active(NEW_YEAR_2027_START),true);
 assert.equal(newYear2027Active(NEW_YEAR_2027_END-1),true);
 assert.equal(newYear2027Active(NEW_YEAR_2027_END),false);
});
test("season override only works on the isolated preview",()=>{
 assert.equal(newYear2027Active(NEW_YEAR_2027_END,true,"2027"),true);
 assert.equal(newYear2027Active(NEW_YEAR_2027_END,false,"2027"),false);
 assert.equal(newYear2027Active(NEW_YEAR_2027_START,true,"off"),false);
 assert.equal(newYear2027Active(NEW_YEAR_2027_START,false,"off"),true);
 assert.equal(newYear2027Active(NEW_YEAR_2027_END,true,["2027"]),false);
});
