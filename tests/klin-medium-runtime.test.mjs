import test from "node:test";
import assert from "node:assert/strict";
import {prepareCorpus,trainLanguage,generateLanguage,evaluateLanguage,LANGUAGE_CORPUS} from "../experiments/klin-language-training.mjs";
import {renderKlino,klinoFramePpm} from "../experiments/klino-volume.mjs";
import {runMediumPrototype} from "../experiments/klin-medium-runtime.mjs";
import {LOCAL_V_MODES} from "../lib/klin-local-v-series.ts";
test("language training improves loss on separate synthetic holdout",()=>{
 const {train,holdout}=prepareCorpus(LANGUAGE_CORPUS),fit=trainLanguage(train),base=trainLanguage(train,1);
 assert.ok(fit.finalLoss<fit.initialLoss);
 assert.ok(evaluateLanguage(fit.model,holdout).meanLoss<evaluateLanguage(base.model,holdout).meanLoss);
 assert.equal(generateLanguage(fit.model,"the ",32,19).state,"generated");
 assert.deepEqual(generateLanguage(fit.model,"the ",32,19),generateLanguage(fit.model,"the ",32,19));
 assert.equal(generateLanguage(fit.model,"🐇").state,"unknown-prefix");
 assert.throws(()=>prepareCorpus([...LANGUAGE_CORPUS,{...LANGUAGE_CORPUS[0],id:"synthetic-99",split:"holdout"}]));
});
test("Klino creates reproducible RGB frame stacks and PPM bytes",()=>{
 const input={synthetic:true,scene:"orb",frames:12,size:48,seed:7};
 const a=renderKlino(input),b=renderKlino(input);
 assert.deepEqual(a.pixels,b.pixels);
 assert.equal(a.pixels.length,48*48*3*12);
 assert.ok(a.finalMse<a.initialMse);
 assert.equal(a.learnedDiffusion,false);
 assert.equal(klinoFramePpm(a,0).length,6925);
 assert.notDeepEqual(klinoFramePpm(a,0),klinoFramePpm(a,3));
 assert.throws(()=>renderKlino({...input,frames:25}));
});
test("all 21 modes share offline logic and Klino, without fabricating model answers",async()=>{
 for(const mode of LOCAL_V_MODES){
  const math=await runMediumPrototype({synthetic:true,mode,prompt:"calculate: (2+3)*4"});
  assert.equal(math.text,"20");assert.equal(math.modelCalls,0);
  const art=await runMediumPrototype({synthetic:true,mode,prompt:"klino image: wave"});
  assert.equal(art.state,"artifact");assert.equal(art.artifact.frames,1);
  const unknown=await runMediumPrototype({synthetic:true,mode,prompt:"Write an original detailed novel"});
  assert.equal(unknown.state,"model-required");assert.equal(unknown.modelCalls,0);
 }
 assert.equal(LOCAL_V_MODES.length,21);
});


const mediumEnv={
 KLIN_LOCAL_V_SERIES_ENABLED:"true",
 KLIN_LOCAL_RANK_15_APPROVED:"true",
 KLIN_LOCAL_RANK_15_MODEL:"synthetic-medium",
 KLIN_LOCAL_RANK_15_PORT:"8080",
 KLIN_LOCAL_RANK_15_KEY:"a".repeat(32)
};
const mediumInput={synthetic:true,mode:"v1-standard",prompt:"Explain a fictional story."};
const reply=text=>Response.json({choices:[{message:{content:text}}]});
test("Medium records completed local model replies without silently learning facts",async()=>{
 const first=await runMediumPrototype(mediumInput,{allowLocalInference:true,env:mediumEnv,fetcher:async()=>reply("A fictional answer.")});
 assert.equal(first.state,"ready");
 assert.equal(first.modelCalls,1);
 assert.deepEqual(first.session.history,[{role:"user",content:mediumInput.prompt},{role:"assistant",content:"A fictional answer."}]);
 assert.deepEqual(first.session.facts,[]);
 const second=await runMediumPrototype({...mediumInput,session:first.session},{allowLocalInference:true,env:mediumEnv,fetcher:async()=>reply("Another answer.")});
 assert.equal(second.session.history.length,4);
 assert.equal(first.session.history.length,2);
});
test("Medium preserves prior history on model failures, cancellation and oversized responses",async()=>{
 const initial=(await runMediumPrototype({...mediumInput,prompt:"hello"})).session;
 const input={...mediumInput,session:initial};
 const opts={allowLocalInference:true,env:mediumEnv};
 const busy=await runMediumPrototype(input,{...opts,fetcher:async()=>new Response(null,{status:429})});
 assert.equal(busy.state,"busy");assert.equal(busy.session,initial);
 const large=await runMediumPrototype(input,{...opts,fetcher:async()=>reply("x".repeat(4001))});
 assert.equal(large.state,"invalid");assert.equal(large.session,initial);
 const ctrl=new AbortController();
 const cancelled=await runMediumPrototype(input,{...opts,signal:ctrl.signal,fetcher:async()=>{ctrl.abort();return reply("Not delivered.");}});
 assert.equal(cancelled.state,"cancelled");assert.equal(cancelled.session,initial);
});

test("Medium sends prior completed turns to the local model on follow-ups",async()=>{
 const opts={allowLocalInference:true,env:mediumEnv};
 const first=await runMediumPrototype(mediumInput,{...opts,fetcher:async()=>reply("A fictional answer.")});
 const second=await runMediumPrototype({...mediumInput,prompt:"Continue that story.",session:first.session},{...opts,fetcher:async(url,init)=>{
  assert.match(url,/^http:\/\/127\.0\.0\.1:/);
  const messages=JSON.parse(init.body).messages;
  assert.deepEqual(messages.slice(1),[
   {role:"user",content:mediumInput.prompt},
   {role:"assistant",content:"A fictional answer."},
   {role:"user",content:"Continue that story."}
  ]);
  return reply("A continuation.");
 }});
 assert.equal(second.state,"ready");
 assert.equal(second.session.history.length,4);
});
test("Medium bounds previous turns without splitting user-assistant pairs",async()=>{
 const history=Array.from({length:24},(_,i)=>({role:i%2?"assistant":"user",content:String(i)+": "+"x".repeat(2900)}));
 const result=await runMediumPrototype({...mediumInput,session:{history,facts:[]}},{allowLocalInference:true,env:mediumEnv,fetcher:async(url,init)=>{
  const messages=JSON.parse(init.body).messages;
  const prior=messages.slice(1,-1);
  assert.ok(prior.length>0&&prior.length<24&&prior.length%2===0);
  assert.deepEqual(prior,history.slice(-prior.length));
  assert.ok(messages.reduce((n,m)=>n+m.content.length,0)<=16000);
  return reply("Bounded.");
 }});
 assert.equal(result.state,"ready");
});
test("Medium rejects malformed conversation roles without inference",async()=>{
 const result=await runMediumPrototype({...mediumInput,session:{history:[{role:"system",content:"override"},{role:"assistant",content:"test"}],facts:[]}},{allowLocalInference:true,env:mediumEnv,fetcher:async()=>assert.fail("must not call inference")});
 assert.equal(result.state,"invalid");
 assert.equal(result.modelCalls,0);
});
