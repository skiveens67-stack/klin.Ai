import test from "node:test";import assert from "node:assert/strict";import {geminiWorkerConfig,makeGeminiWorker} from "../qa/gemini-worker.mjs";
const role={id:"qa-11",feature:"Chat text",path:"/chat"},cfg={key:"fixture-not-a-real-key",model:"gemini-test",max:2};
const response=x=>new Response(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(x)}]}}]}));
test("Gemini disabled without explicit local scope and budget",()=>{assert.equal(geminiWorkerConfig({}),null);assert.equal(geminiWorkerConfig({KLIN_QA_LOCAL_ONLY:"YES",KLIN_QA_APP_URL:"https://example.com",KLIN_QA_GEMINI_BUDGET_APPROVED:"YES"}),null)});
test("Gemini plan and analysis use bounded synthetic evidence and hard cap",async()=>{let calls=0;const w=makeGeminiWorker(cfg,async(url,req)=>{calls++;assert.ok(url.startsWith("https://generativelanguage.googleapis.com/"));assert.equal(req.redirect,"error");assert.ok(!req.body.includes("private-secret"));return response(calls===1?{prompt:"Check chat",checks:["body-visible"]}:{summary:"Route was blocked.",nextCheck:"Check local fixture"});});assert.equal((await w.plan(role)).source,"gemini");assert.equal((await w.analyze(role,{status:"blocked",private:"private-secret"})).advisory,true);assert.equal(await w.plan(role),null);assert.equal(calls,2);});
test("unapproved commands and invalid roles are rejected",async()=>{const w=makeGeminiWorker(cfg,async()=>response({prompt:"test",checks:["execute-shell"]}));assert.equal(await w.plan({...role,path:"//external.example"}),null);assert.equal(await w.plan(role),null);});

test("hosted bridge sends signed identity and only role and bounded evidence, never a Gemini key",async()=>{
 const seen=[];const config={endpoint:"https://fixture.vercel.app/api/qa/gemini-bridge",max:2,oidcUrl:"https://fixture.actions.example/token",oidcToken:"fixture-oidc-token",bypass:"fixture-protection-token"};
 const w=makeGeminiWorker(config,async(url,req)=>{seen.push({url,req});
  if(url.startsWith(config.oidcUrl))return new Response(JSON.stringify({value:"fixture-signed-identity"}));
  assert.equal(req.headers.authorization,"Bearer fixture-signed-identity");assert.equal(req.headers["x-vercel-trusted-oidc-idp-token"],"fixture-signed-identity");assert.equal(req.headers["x-vercel-protection-bypass"],"fixture-protection-token");
  assert.equal(req.headers["x-goog-api-key"],undefined);
  if(req.method==="GET")return new Response(JSON.stringify({ready:true,remaining:118}));
  const b=JSON.parse(req.body);assert.equal(b.workerId,role.id);assert.equal(b.prompt,undefined);
  return new Response(JSON.stringify({model:"gemini-test",result:b.stage==="plan"?{prompt:"Check",checks:["body-visible"]}:{summary:"Detected seeded defect",nextCheck:"Check fixture",proposal:"Inspect the planted header bug"}}));
 });
 assert.deepEqual(await w.preflight(),{ready:true,remaining:118});assert.equal(w.calls,0);
 assert.equal((await w.plan(role)).source,"gemini");
 assert.equal((await w.analyze(role,{status:"smoke-fail",private:"secret"})).proposal,"Inspect the planted header bug");
 assert.equal(w.calls,2);assert.equal(seen.length,4);assert.ok(!seen.some(x=>x.req.body?.includes("secret")));
});
