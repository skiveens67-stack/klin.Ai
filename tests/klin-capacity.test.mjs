import test from "node:test";import assert from "node:assert/strict";import {boundedInteger,boundedHistory,createProviderGate,shouldReadOldChats} from "../lib/klin-capacity.ts";
test("per-instance capacity bounds and idempotent release",()=>{let now=0;const g=createProviderGate(2,()=>now);const a=g.acquire(),b=g.acquire();assert.ok(a&&b);assert.equal(g.acquire(),null);a();a();assert.equal(g.state().active,1);const c=g.acquire();g.backoff("10");b();c();assert.equal(g.acquire(),null);now=10001;assert.ok(g.acquire());});
test("newest context wins while preserving chronological order and input",()=>{const x=[{content:"newest"},{content:"middle"},{content:"oldest"}];assert.deepEqual(boundedHistory(x,9,8).map(y=>y.content),["mid","newest"]);assert.equal(x[1].content,"middle");assert.equal(boundedHistory([{content:"a".repeat(50000)}])[0].content.length,8000);});
test("limit configuration and greeting optimization",()=>{assert.equal(boundedInteger(undefined,32,1,256),32);assert.equal(boundedInteger("999",32,1,256),32);assert.equal(boundedInteger("64",32,1,256),64);assert.equal(shouldReadOldChats("Hi!"),false);assert.equal(shouldReadOldChats("Remember my project"),true);});

import {alternateBrains,capacityFallbackStatus,trafficPolicy} from "../lib/klin-brain-alternates.ts";
test("alternate providers disabled by default; explicit free plan and credential configuration required",()=>{
 const key="example-test-key-not-a-real-key";
 const env={GROQ_API_KEY:key,KLIN_GROQ_MODEL:"example-model",OPENROUTER_API_KEY:key,KLIN_CLOUDFLARE_CHAT_TOKEN:key,CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),KLIN_CLOUDFLARE_CHAT_MODEL:"@cf/example/model"};
 assert.deepEqual(alternateBrains(env),[]);
 assert.deepEqual(alternateBrains({...env,KLIN_ALTERNATE_BRAINS_ENABLED:"true"}),[]);
 const result=alternateBrains({...env,KLIN_ALTERNATE_BRAINS_ENABLED:"true",KLIN_GROQ_FREE_PLAN_VERIFIED:"true",KLIN_OPENROUTER_FREE_PLAN_VERIFIED:"true",KLIN_CLOUDFLARE_FREE_PLAN_VERIFIED:"true"});
 assert.deepEqual(result.map(x=>x.provider),["groq","openrouter","cloudflare"]);assert.equal(result[1].model,"openrouter/free");
 assert.equal(result[2].endpoint,"https://api.cloudflare.com/client/v4/accounts/"+"a".repeat(32)+"/ai/v1/chat/completions");
 for(const status of [400,401,402,403,404,408,500,502,504])assert.equal(capacityFallbackStatus(status),false);
 for(const status of [429,503])assert.equal(capacityFallbackStatus(status),true);
});
test("goal thresholds are not assumed production capacity",()=>{
 assert.equal(trafficPolicy(450000,500000,null).mode,"unverified");
 assert.equal(trafficPolicy(449999,500000,500000).mode,"normal");
 assert.equal(trafficPolicy(450000,500000,500000).mode,"slow");
 assert.equal(trafficPolicy(500000,500000,500000).mode,"pause");
 assert.equal(trafficPolicy(9499999,10000000,10000000).mode,"normal");
 assert.equal(trafficPolicy(9500000,10000000,10000000).mode,"slow");
 assert.equal(trafficPolicy(10000000,10000000,10000000).mode,"pause");
 assert.deepEqual(trafficPolicy(900,500000,1000),{mode:"slow",slowdown:900,ceiling:1000});
});
test("local waiting is bounded and releases on recovery",async()=>{
 const gate=createProviderGate(1),release=gate.acquire();assert.ok(release);
 const queued=gate.waitForSlot(1000,1);assert.equal(gate.state().waiting,1);
 assert.equal(await gate.waitForSlot(1000,1),null);
 release();const next=await queued;assert.ok(next);assert.equal(gate.state().waiting,0);next();
 assert.equal(gate.state().active,0);
});
test("local wait stops on cancellation and explicit provider backoff",async()=>{
 const gate=createProviderGate(1),release=gate.acquire();const controller=new AbortController();
 const pending=gate.waitForSlot(1000,1,controller.signal);controller.abort();
 assert.equal(await pending,null);assert.equal(gate.state().waiting,0);
 gate.backoff("10");release();assert.equal(await gate.waitForSlot(1000,1),null);
});
