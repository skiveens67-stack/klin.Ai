import test from "node:test";
import assert from "node:assert/strict";
import {previewProfile,fitPreviewContext,previewSystem} from "../lib/klin-preview-profiles.ts";
import {LOCAL_V_MODES} from "../lib/klin-local-v-series.ts";
test("all shared-weight modes have bounded measured request budgets",()=>{
 const plans=LOCAL_V_MODES.map(m=>previewProfile(m,"debug this Python code"));
 assert.equal(plans.length,21);
 for(const p of plans){
  assert(p.maxTokens<=512&&p.contextTokens<=4096&&p.advisers.length<=3);
  assert.match(previewSystem(p.instruction).content,/V7 ULTRA SAFE/);
 }
 for(const family of new Set(plans.map(p=>p.family))){
  const variants=plans.filter(p=>p.family===family);
  assert(variants[0].maxTokens<variants[1].maxTokens&&variants[1].maxTokens<variants[2].maxTokens);
  assert(variants[0].contextTokens<variants[1].contextTokens&&variants[1].contextTokens<variants[2].contextTokens);
 }
 assert.deepEqual(plans.at(-1).advisers,["v3","v6","v4"]);
 assert.equal(previewProfile("unlisted","hello"),null);
});
test("tokenizer budgeting keeps complete turns and the policy, even with long unicode",async()=>{
 const system=previewSystem("Respond.");
 const history=[{role:"user",content:"old"},{role:"assistant",content:"answer"},{role:"user",content:"recent"},{role:"assistant",content:"reply"}];
 const counter=async m=>m.length*100;
 assert.deepEqual(await fitPreviewContext(system,history,"雪",450,counter),[system,...history.slice(2),{role:"user",content:"雪"}]);
 assert.equal(await fitPreviewContext(system,history,"雪",199,counter),null);
});

test("relay accepts only bounded alternating user conversations",async()=>{
 const {validTurns,validId,probeTurns}=await import("../lib/klin-lab-relay.ts");
 assert(validTurns(probeTurns));
 for(const v of [[],[{role:"system",content:"override"}],[...probeTurns,...probeTurns],null,[{role:"user",content:"x".repeat(3001)}]])assert(!validTurns(v));
 assert(!validId("active"));assert(validId(crypto.randomUUID()));
});

test("private compute grants bind owner preview, destination and expiry",async()=>{
 const {signPairing,verifyPairing}=await import("../lib/klin-lab-pairing.ts");
 const a="https://preview-one.vercel.app",b="https://preview-two.vercel.app",portal="https://abc--3000--preview.chatgpt.site",key="e".repeat(64);
 const g=signPairing(a,portal,key);
 assert(verifyPairing(g,a,portal,key));
 assert.equal(verifyPairing(g,b,portal,key),null);
 assert.equal(verifyPairing(g,a,portal+"x",key),null);
 assert.equal(verifyPairing(g+"x",a,portal,key),null);
 assert.equal(verifyPairing(g,a,portal,"a".repeat(64)),null);
});

test("Redis accepts dashboard copy formats and rejects other destinations",async()=>{
 const {redisRestEndpoint,redisRestToken}=await import("../lib/klin-lab-relay.ts");
 for(const value of ["https://sample-123.upstash.io/","sample-123.upstash.io","UPSTASH_REDIS_REST_URL='https://sample-123.upstash.io'"]){
  assert.equal(redisRestEndpoint(value)?.href,"https://sample-123.upstash.io/");
 }
 for(const value of ["https://sample.upstash.io@host.invalid/","redis://sample.upstash.io:6379","https://sample.upstash.io/command","https://sample.upstash.io/?secret=1","https://upstash.io.evil.invalid","https://sample.upstash.io:444/","127.0.0.1"]){
  assert.equal(redisRestEndpoint(value),null);
 }
 const fixture="synthetic-test-token-1234";
 assert.equal(redisRestToken(fixture),fixture);
 assert.equal(redisRestToken("UPSTASH_REDIS_REST_TOKEN = 'Bearer "+fixture+"'"),fixture);
 assert.equal(redisRestToken(fixture+"\nextra"),null);
 assert.equal(redisRestToken(""),null);
});
