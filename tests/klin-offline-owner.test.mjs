import test from "node:test";
import assert from "node:assert/strict";
import {offlineDraftDbName,offlineDraftSyncAllowed} from "../lib/klin-offline-owner.ts";
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002",key="10000000-0000-4000-8000-000000000001";
test("draft databases are isolated by account and anonymous access is rejected",()=>{assert.notEqual(offlineDraftDbName(a),offlineDraftDbName(b));assert.throws(()=>offlineDraftDbName(undefined));assert.throws(()=>offlineDraftDbName("shared"));assert.notEqual(offlineDraftDbName(a),"klin-offline")});
test("sync requires original authenticated account and a valid idempotency key",()=>{assert.equal(offlineDraftSyncAllowed(a,a,key),true);assert.equal(offlineDraftSyncAllowed(a,b,key),false);assert.equal(offlineDraftSyncAllowed(a,a,null),false);assert.equal(offlineDraftSyncAllowed(null,a,key),false);assert.equal(offlineDraftSyncAllowed(a,null,key),false)});
