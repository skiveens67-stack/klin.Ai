import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as pause} from "node:timers/promises";
import {publishLabProgress} from "../lib/klin-lab-progress.ts";

test("the first visible chunk wakes the relay before its next heartbeat", async()=>{
 const controller=new AbortController();
 const first=Promise.withResolvers(), published=Promise.withResolvers();
 let writes=0;
 const result=publishLabProgress({firstChunk:first.promise,signal:controller.signal,intervalMs:5000,publish:async()=>{
  writes++;
  controller.abort();
  published.resolve();
  return true;
 }});
 try{
  assert.equal(writes,0);
  first.resolve();
  await Promise.race([published.promise,pause(1000,undefined,{ref:false}).then(()=>{throw Error("First chunk waited for the heartbeat");})]);
  assert.equal(await result,true);
  assert.equal(writes,1);
 }finally{controller.abort();}
});

test("quiet inference still sends a heartbeat and a fenced write stops its updates",async()=>{
 let writes=0;
 const completed=await publishLabProgress({firstChunk:new Promise(()=>{}),signal:new AbortController().signal,intervalMs:10,publish:async()=>{writes++;return false;}});
 assert.equal(completed,false);
 assert.equal(writes,1);
});

test("cancelled work does not publish a stale working frame", async()=>{
 const controller=new AbortController();
 const first=Promise.withResolvers();
 const result=publishLabProgress({firstChunk:first.promise,signal:controller.signal,publish:async()=>{assert.fail("Cancelled work reached the relay");}});
 controller.abort();
 first.resolve();
 assert.equal(await result,true);
});
