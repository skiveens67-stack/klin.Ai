import test from "node:test";
import assert from "node:assert/strict";
import {waitForAdmission} from "../lib/klin-admission-wait.ts";
function timer(){let now=0;return {clock:()=>now,sleep:async ms=>{now+=ms}}}
test("waits for busy capacity and resumes without rejecting",async()=>{let calls=0,notices=0;const result=await waitForAdmission(async()=>++calls<3?{state:"busy"}:{state:"ready",value:42},{...timer(),waitMs:12000,onWaiting:()=>notices++});assert.deepEqual(result,{state:"ready",value:42});assert.equal(calls,3);assert.equal(notices,1)});
test("does not retry unknown reservation results",async()=>{let calls=0;const result=await waitForAdmission(async()=>{calls++;return {state:"unavailable"}},{...timer(),waitMs:12000});assert.equal(result.state,"unavailable");assert.equal(calls,1)});
test("ends at bounded deadline and does not start provider work",async()=>{let calls=0;const result=await waitForAdmission(async()=>{calls++;return {state:"busy"}},{...timer(),waitMs:3000});assert.equal(result.state,"busy");assert.ok(calls<=4)});
test("cancellation prevents subsequent attempts",async()=>{const controller=new AbortController();let calls=0;const result=await waitForAdmission(async()=>{calls++;return {state:"busy"}},{...timer(),waitMs:12000,signal:controller.signal,sleep:async()=>controller.abort()});assert.equal(result.state,"cancelled");assert.equal(calls,1)});
test("zero waiting budget retains non-chat callers' immediate behavior",async()=>{let calls=0;const result=await waitForAdmission(async()=>{calls++;return {state:"busy"}},{...timer(),waitMs:0});assert.equal(result.state,"busy");assert.equal(calls,1)});
