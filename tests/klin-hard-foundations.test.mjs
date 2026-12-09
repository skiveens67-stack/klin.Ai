import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {exactReasoning,verifyArithmetic,createHardMemory,reviewCandidateAnswers} from "../experiments/klin-hard-reasoning.mjs";
import {createHardAdmission,verifyCheckpointBytes,summarizeTrainingIntervals} from "../experiments/klin-hard-resources.mjs";
test("exact reasoning handles rational values, precedence, negatives and prior math error",()=>{
 for(const [q,a] of [["28-3+6","31"],["0.1+0.2","3/10"],["1/3+1/6","1/2"],["-(3+2)*4","-20"],["2*(3+4)/5","14/5"],["0.0001/2","1/20000"]])assert.equal(exactReasoning(q),a);
 assert.equal(verifyArithmetic({expression:"28-3+6",candidate:"40"}).answer,"31");
 assert.equal(verifyArithmetic({expression:"1/2",candidate:"0.5"}).state,"verified");
 assert.equal(verifyArithmetic({expression:"1+1",candidate:"unknown"}).state,"corrected");
});
test("reasoning rejects malformed or unbounded expressions",()=>{
 for(const q of ["1/0","1 2","1..2","2(3)","(1+2","1+","alert(1)","2**3","(".repeat(18)+"1"+")".repeat(18),"9".repeat(30)])assert.throws(()=>exactReasoning(q),q);
});
const scope={owner:"ownerA",project:"projectA"};
const rec=(overrides={})=>({...scope,synthetic:true,approved:true,id:"fact",text:"blue bridge",revision:1,...overrides});
test("memory is owner/project isolated, revision controlled and removable",()=>{
 const m=createHardMemory(scope),other=createHardMemory({owner:"ownerB",project:"projectA"});
 m.remember(rec());assert.equal(m.search("bridge")[0].text,"blue bridge");assert.equal(other.search("bridge").length,0);
 for(const r of [rec({owner:"ownerB"}),rec({project:"projectB"}),rec({approved:false}),rec({synthetic:false}),rec()])assert.throws(()=>m.remember(r));
 m.remember(rec({revision:2,text:"green bridge"}));assert.equal(m.search("bridge")[0].trust,"untrusted-memory");
 assert.equal(m.forget("fact",1),false);assert.equal(m.forget("fact",2),true);assert.equal(m.size(),0);
});
test("memory retrieval obeys result and character budgets",()=>{
 const m=createHardMemory(scope);m.remember(rec({id:"a",text:"blue bridge"}));m.remember(rec({id:"b",text:"blue bridge river"}));
 assert.equal(m.search("bridge",1,4)[0].text.length,4);assert.equal(m.search("unknown").length,0);m.clear();assert.equal(m.size(),0);
});
const c=(id,answer)=>({id,answer,approved:true,checkpoint:id.repeat(64)});
test("agreement requires a majority of distinct checkpoints and never claims truth",()=>{
 const r=reviewCandidateAnswers([c("a","31"),c("b","31"),c("c","40")]);
 assert.equal(r.state,"agreement");assert.equal(r.answer,"31");assert.equal(r.truthVerified,false);
 assert.equal(reviewCandidateAnswers([c("a","31"),c("b","40")]).state,"needs-review");
 assert.throws(()=>reviewCandidateAnswers([c("a","31"),c("a","31")]));
 assert.throws(()=>reviewCandidateAnswers([{...c("a","31"),approved:false}]));
});
test("queue is bounded; expired worker holds slot until confirmed release",()=>{
 let t=1000;const gate=createHardAdmission({slots:1,queueLimit:2,clock:()=>t});
 assert.equal(gate.submit("a"),true);assert.equal(gate.submit("b"),true);assert.equal(gate.submit("c"),false);
 const a=gate.acquire(100);assert.equal(a.id,"a");assert.equal(gate.submit("a"),false);assert.equal(gate.acquire(),null);
 t=1100;assert.equal(gate.state().expired,1);assert.equal(gate.renew("a",a.token),false);assert.equal(gate.acquire(),null);
 assert.equal(gate.release("a",a.token+1),false);assert.equal(gate.release("a",a.token),true);
 const b=gate.acquire();assert.equal(b.id,"b");assert.equal(gate.renew("b",b.token),true);assert.equal(gate.release("b",b.token),true);
 assert.equal(gate.submit("c"),true);assert.equal(gate.cancelQueued("c"),true);assert.equal(gate.state().queued,0);
});
test("checkpoint byte verification detects changed data",()=>{
 const bytes=Buffer.from("approved synthetic checkpoint");const d=createHash("sha256").update(bytes).digest("hex");
 assert.equal(verifyCheckpointBytes(bytes,d),true);assert.equal(verifyCheckpointBytes(Buffer.from("corrupt"),d),false);
 assert.equal(verifyCheckpointBytes(bytes,"bad"),false);
});
const report={runId:"r1",lineage:"l1",parent:"a".repeat(64),checkpoint:"b".repeat(64),startTokens:0,endTokens:100,elapsedMs:500,trainableParameters:2560,totalParameters:4022468096};
test("token intervals reject replay, overlap, broken parent and parameter confusion",()=>{
 const next={...report,runId:"r2",parent:report.checkpoint,checkpoint:"c".repeat(64),startTokens:100,endTokens:150};
 const r=summarizeTrainingIntervals([report,next]);
 assert.equal(r.reportedTokenPresentations,150);assert.equal(r.reportedTrainingMs,1000);assert.equal(r.telemetryVerified,false);
 for(const reports of [[report,report],[report,{...next,startTokens:99}],[report,{...next,parent:report.parent}],[{...report,trainableParameters:report.totalParameters+1}],[{...report,elapsedMs:3300001}]])assert.throws(()=>summarizeTrainingIntervals(reports));
});

import {executeHardFixture} from "../experiments/klin-hard-execution.mjs";
const fixture={
 synthetic:true,limits:{parallel:2,units:10},
 tasks:[{id:"math",kind:"reasoning",units:1,dependsOn:[],resources:[]},{id:"artifact",kind:"review",units:1,dependsOn:["math"],resources:[]}],
 operations:[{id:"math",tool:"arithmetic",expression:"28-3+6",candidate:"40"},{id:"artifact",tool:"check-text",text:"test artifact",sha256:createHash("sha256").update("test artifact").digest("hex")}]
};
test("Hard executes real local arithmetic and digest verification without claiming model quality",()=>{
 const r=executeHardFixture(fixture);assert.equal(r.state,"fixture-passed");assert.equal(r.results[0].value.answer,"31");assert.equal(r.results[0].value.originalMatched,false);assert.equal(r.realModelVerified,false);assert.equal(r.releaseApproved,false);
});
test("Hard rejects unapproved operations, skips dependencies after failure and respects cancellation",()=>{
 const broken={...fixture,operations:[{...fixture.operations[0],expression:"1/0"},fixture.operations[1]]};
 assert.deepEqual(executeHardFixture(broken).results.map(x=>x.state),["failed","skipped"]);
 const controller=new AbortController();controller.abort();assert.deepEqual(executeHardFixture(fixture,{signal:controller.signal}).results.map(x=>x.state),["skipped","skipped"]);
 assert.throws(()=>executeHardFixture({...fixture,operations:[{...fixture.operations[0],tool:"shell"},fixture.operations[1]]}));
});

import {coordinateHardBrain} from "../experiments/klin-hard-coordination.mjs";
const slots=Array.from({length:15},(_,i)=>({rank:i+1,port:String(8080+i),model:"model-"+(i+1),key:"a".repeat(32),specialty:"general",checkpoint:(i+1).toString(16).padStart(64,"0"),approved:true}));
const brainInput={synthetic:true,mode:"v6-standard",prompt:"Reply with the sum of 2 and 2.",task:"general"};
test("all 21 modes retain rank mapping and use distinct approved loopback slots",async()=>{
 for(const family of ["v1","v2","v3","v4","v5","v6","x1"])for(const [variant,count] of [["standard",3],["ultra",4],["ultra-smart",5]]){
  const urls=[];const result=await coordinateHardBrain({...brainInput,mode:family+"-"+variant},{slots,fetcher:async(url,init)=>{
   assert.match(url,/^http:\/\/127\.0\.0\.1:80[89]\d\/v1\/chat\/completions$/);assert.equal(init.redirect,"error");assert.match(JSON.parse(init.body).messages[0].content,/KLIN V7 ULTRA SAFE/);urls.push(url);
   return Response.json({choices:[{message:{content:"4"}}]});
  }});
  const expected=family==="v6"||family==="x1"?count:1;assert.equal(result.calls,expected);assert.equal(new Set(urls).size,expected);assert.equal(result.answer,"4");assert.equal(result.qualityVerified,false);assert.equal(result.externalFallback,false);
 }
});
test("coordination fails closed for duplicate checkpoints, insufficient slots or unavailable inference",async()=>{
 const noCall=async()=>assert.fail("unexpected call");
 assert.equal((await coordinateHardBrain(brainInput,{slots:[slots[0],{...slots[1],checkpoint:slots[0].checkpoint}],fetcher:noCall})).state,"invalid");
 assert.equal((await coordinateHardBrain(brainInput,{slots:slots.slice(0,2),fetcher:noCall})).state,"unavailable");
 const bad=await coordinateHardBrain(brainInput,{slots,fetcher:async()=>new Response(null,{status:429})});assert.equal(bad.state,"unavailable");assert.equal(bad.externalFallback,false);
 const c=new AbortController();c.abort();assert.equal((await coordinateHardBrain(brainInput,{slots,signal:c.signal,fetcher:noCall})).state,"cancelled");
});

test("identical output checkpoint digests cannot be counted twice across lineages",()=>{
 assert.throws(()=>summarizeTrainingIntervals([report,{...report,runId:"r2",lineage:"l2"}]));
});
test("malformed operator configuration fails before inference",async()=>{
 for(const change of [{port:undefined},{port:"443"},{model:123},{key:123}]){
  const r=await coordinateHardBrain(brainInput,{slots:[{...slots[0],...change},...slots.slice(1)],fetcher:async()=>assert.fail("unexpected call")});
  assert.equal(r.state,"invalid");assert.equal(r.calls,0);
 }
});
