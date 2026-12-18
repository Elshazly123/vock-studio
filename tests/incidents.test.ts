import test from "node:test";
import assert from "node:assert/strict";
import {safeLabels,incidentHour,explainIncident} from "../src/lib/incident-policy";
test("private payloads never become incident labels",()=>assert.deepEqual(safeLabels("customer@example.com","postgresql://password"),{operation:"server.other",code:"unexpected"}));
test("known error codes retain their safe reason",()=>{assert.equal(safeLabels("booking.payment","P2024").code,"P2024");assert.match(explainIncident("P2024")[0],/اتصالات/)});
test("hour buckets aggregate adjacent errors",()=>assert.equal(incidentHour(new Date("2026-12-18T18:59:59Z")).toISOString(),"2026-12-18T18:00:00.000Z"));
