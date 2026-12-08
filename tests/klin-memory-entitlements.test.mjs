import test from "node:test";
import assert from "node:assert/strict";
import {MEMORY_LIMITS,memoryLimit,memoryUsage,prepareChatHandoff} from "../lib/klin-memory-entitlements.ts";
test("tier limits and unknown plans",()=>{
 assert.equal(memoryLimit("free"),100);assert.equal(memoryLimit("pro"),400);assert.equal(memoryLimit("enterprise"),3000);
 assert.equal(memoryLimit("klin_infinite"),100);
 const limits=Object.values(MEMORY_LIMITS);assert.ok(limits.every((n,i)=>i===0||n>=limits[i-1]));
});
test("full and downgraded accounts keep their memories but cannot add",()=>{
 const usage=memoryUsage(200,100);
 assert.equal(usage.overLimit,true);assert.equal(usage.maySave,false);assert.equal(usage.mayRead,true);assert.equal(usage.mayDelete,true);
 assert.equal(memoryUsage(99,100).maySave,true);assert.equal(memoryUsage(100,100).full,true);
});
test("reviewed handoff is separate from permanent memory",()=>{
 assert.equal(prepareChatHandoff("Continue the fictional project.").permanentMemorySlots,0);
 assert.equal(prepareChatHandoff("Continue the fictional project.").requiresUserReview,true);
 assert.throws(()=>prepareChatHandoff("x".repeat(6001)));
});
