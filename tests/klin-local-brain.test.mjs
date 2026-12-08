import test from "node:test";
import assert from "node:assert/strict";
import {askLocalBrain,localBrainConfig} from "../lib/klin-local-brain.ts";
const env={KLIN_LOCAL_BRAIN_ENABLED:"true",KLIN_LOCAL_BRAIN_KEY:"a".repeat(32),KLIN_LOCAL_BRAIN_MODEL:"klin-local-v1"};
const messages=[{role:"user",content:"What is 2 plus 2?"}];
test("disabled by default and rejects missing or malformed configuration",()=>{
 assert.equal(localBrainConfig({}),null);
 assert.equal(localBrainConfig({...env,KLIN_LOCAL_BRAIN_KEY:"short"}),null);
 assert.equal(localBrainConfig({...env,KLIN_LOCAL_BRAIN_MODEL:"https://example.org"}),null);
});
test("only sends to loopback, never follows redirects or invokes external providers",async()=>{
 let calls=0;
 const result=await askLocalBrain(messages,{env:{...env,KLIN_LOCAL_BRAIN_URL:"https://example.org"},fetcher:async(url,init)=>{
  calls++;
  assert.equal(url,"http://127.0.0.1:8080/v1/chat/completions");
  assert.equal(init.redirect,"error");
  assert.equal(init.headers.Authorization,"Bearer "+env.KLIN_LOCAL_BRAIN_KEY);
  assert.equal(JSON.parse(init.body).max_tokens,512);
  return Response.json({choices:[{message:{content:"4"}}]});
 }});
 assert.deepEqual(result,{state:"ready",text:"4"});assert.equal(calls,1);
});
test("capacity, invalid requests, malformed outputs and network failure remain distinct",async()=>{
 const run=(fetcher)=>askLocalBrain(messages,{env,fetcher});
 assert.deepEqual(await run(async()=>new Response(null,{status:429})),{state:"busy"});
 assert.deepEqual(await run(async()=>Response.json({choices:[]})),{state:"unavailable"});
 assert.deepEqual(await run(async()=>{throw Error("offline")}),{state:"unavailable"});
 assert.deepEqual(await askLocalBrain([{role:"user",content:"x".repeat(8001)}],{env,fetcher:async()=>assert.fail("must not call")}),{state:"invalid"});
 assert.deepEqual(await run(async()=>new Response("x".repeat(65537))),{state:"unavailable"});
});
test("cancelled requests do not start",async()=>{
 const controller=new AbortController();controller.abort();
 assert.deepEqual(await askLocalBrain(messages,{env,signal:controller.signal,fetcher:async()=>assert.fail("must not call")}),{state:"cancelled"});
});
