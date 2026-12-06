import test from "node:test";import assert from "node:assert/strict";import {summarizeStage,runMailboxCapacity} from "../qa/mailbox-capacity.mjs";
test("latency and successful throughput metrics",()=>{assert.deepEqual(summarizeStage([{ok:true,ms:10},{ok:false,ms:50},{ok:true,ms:20}],1000),{users:3,successful:2,failed:1,elapsedMs:1000,p50Ms:20,p95Ms:50,p99Ms:50,successfulWorkflowsPerSecond:2});});
test("rejects hosted targets before invoking any request",async()=>{await assert.rejects(runMailboxCapacity({workers:Array(59).fill({}),seed:()=>{throw Error("must not run")}},{}),/Disposable/);});
