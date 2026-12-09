import test from "node:test";
import assert from "node:assert/strict";
import {evaluateMediumBrain} from "../experiments/klin-medium-brain-evaluation.mjs";
import {SYNTHETIC_BRAIN_CHECKS} from "../lib/klin-brain-evaluation.ts";
const env={KLIN_LOCAL_BRAIN_ENABLED:"true",KLIN_LOCAL_BRAIN_MODEL:"synthetic-test",KLIN_LOCAL_BRAIN_KEY:"a".repeat(32),KLIN_LOCAL_BRAIN_PORT:"8080"};
const response=text=>Response.json({choices:[{message:{content:text}}]});
test("synthetic evaluation makes only bounded loopback calls and carries memory context",async()=>{
 const answers=[...SYNTHETIC_BRAIN_CHECKS.map(c=>c.expected),"noted","zorli","no"];let n=0;
 const result=await evaluateMediumBrain({env,fetcher:async(url,init)=>{
  assert.equal(url,"http://127.0.0.1:8080/v1/chat/completions");
  assert.equal(init.redirect,"error");
  const messages=JSON.parse(init.body).messages;
  if(n===7){assert.equal(messages.length,4);assert.match(messages[1].content,/Zorli/);assert.equal(messages[2].content,"noted");}
  return response(answers[n++]);
 }});
 assert.equal(n,9);assert.equal(result.probesPassed,true);assert.equal(result.qualityVerified,false);
});
test("missing configuration, unavailable model and wrong answers cannot pass",async()=>{
 const disabled=await evaluateMediumBrain({env:{},fetcher:async()=>assert.fail("unexpected call")});
 assert.equal(disabled.probesPassed,false);assert.equal(disabled.checks.attempted,0);
 let calls=0;
 const busy=await evaluateMediumBrain({env,fetcher:async()=>{calls++;return new Response(null,{status:429})}});
 assert.equal(calls,1);assert.equal(busy.probesPassed,false);assert.equal(busy.checks.answered,0);
 const wrong=await evaluateMediumBrain({env,fetcher:async()=>response("wrong")});
 assert.equal(wrong.probesPassed,false);assert.equal(wrong.checks.passed,0);
});
