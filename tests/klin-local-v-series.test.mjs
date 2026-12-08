import test from "node:test";
import assert from "node:assert/strict";
import {LOCAL_V_MODES,runLocalMode} from "../lib/klin-local-v-series.ts";
const env={KLIN_LOCAL_V_SERIES_ENABLED:"true"};
for(let rank=1;rank<=15;rank++){
 const prefix="KLIN_LOCAL_RANK_"+rank+"_";
 Object.assign(env,{[prefix+"APPROVED"]:"true",[prefix+"MODEL"]:"local-model-"+rank,[prefix+"PORT"]:String(8079+rank),[prefix+"KEY"]:"a".repeat(32),[prefix+"SPECIALTY"]:rank===15?"coding":"general"});
}
test("all 21 modes use only approved loopback models and bounded calls",async()=>{
 assert.equal(new Set(LOCAL_V_MODES).size,21);
 for(const mode of LOCAL_V_MODES){
  const requests=[];
  const result=await runLocalMode({synthetic:true,mode,prompt:"What is 2 plus 2?"},{env,fetcher:async(url,init)=>{
   assert.match(url,/^http:\/\/127\.0\.0\.1:80(?:8[0-9]|9[0-9])\/v1\/chat\/completions$/);
   assert.equal(init.redirect,"error");
   const body=JSON.parse(init.body);assert.match(body.messages[0].content,/KLIN V7 ULTRA SAFE/);
   assert.equal(body.max_tokens,512);requests.push(body.model);
   return Response.json({choices:[{message:{content:"4"}}]});
  }});
  const variant=mode.endsWith("ultra-smart")?2:mode.endsWith("ultra")?1:0;
  const expected=mode.startsWith("v6-")||mode.startsWith("x1-")?3+variant:1;
  assert.equal(result.state,"ready",mode);assert.equal(result.calls,expected,mode);
  assert.equal(new Set(requests).size,expected,mode);
  if(expected===1)assert.equal(requests[0],"local-model-"+(15-((Number(mode[1])-1)*3+variant)));
 }
});
test("disabled, missing slots, unapproved slots, invalid mode and cancellation do not call inference",async()=>{
 const noCall=async()=>assert.fail("must not call inference");
 const input={synthetic:true,mode:"v6-ultra-smart",prompt:"test"};
 assert.equal((await runLocalMode(input,{env:{},fetcher:noCall})).state,"disabled");
 assert.equal((await runLocalMode(input,{env:{...env,KLIN_LOCAL_RANK_5_APPROVED:"false"},fetcher:noCall})).state,"unavailable");
 assert.equal((await runLocalMode({...input,mode:"bad"},{env,fetcher:noCall})).state,"invalid");
 assert.equal((await runLocalMode({...input,synthetic:false},{env,fetcher:noCall})).state,"invalid");
 assert.equal((await runLocalMode(input,{env:{...env,KLIN_LOCAL_RANK_2_PORT:"8080"},fetcher:noCall})).state,"invalid");
 const ctrl=new AbortController();ctrl.abort();
 assert.equal((await runLocalMode(input,{env,signal:ctrl.signal,fetcher:noCall})).state,"cancelled");
});
test("X1 task selection can use a lower ranked specialist, and no fallback on failure",async()=>{
 const calls=[];
 const result=await runLocalMode({synthetic:true,mode:"x1-standard",prompt:"Debug this Python code."},{env,fetcher:async(url,init)=>{
  calls.push(JSON.parse(init.body).model);return Response.json({choices:[{message:{content:"test"}}]});
 }});
 assert.equal(result.state,"ready");assert.equal(calls.at(-1),"local-model-15");
 let attempts=0;
 const failed=await runLocalMode({synthetic:true,mode:"v6-ultra-smart",prompt:"test"},{env,fetcher:async()=>{attempts++;return new Response(null,{status:429})}});
 assert.equal(failed.state,"busy");assert.equal(attempts,1);
});
