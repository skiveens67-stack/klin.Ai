import test from "node:test";
import assert from "node:assert/strict";
import {newSyntheticSession,rememberApprovedFact,forgetApprovedFact,exactFactAnswer,appendCompletedTurn,clearSyntheticSession} from "../lib/klin-brain-session.ts";
import {runOfflineFoundation} from "../lib/klin-offline-foundation.ts";
import {LOCAL_V_MODES} from "../lib/klin-local-v-series.ts";
test("each of 21 modes answers deterministic arithmetic without a model",()=>{
 for(const mode of LOCAL_V_MODES){
  const out=runOfflineFoundation({synthetic:true,mode,prompt:"17 plus 25",session:newSyntheticSession()});
  assert.equal(out.state,"answered");assert.equal(out.text,"42");assert.equal(out.modelCalls,0);assert.equal(out.session.history.length,2);
 }
});
test("explicit approved facts are isolated, reversible and not learned from ordinary prompts",()=>{
 const initial=newSyntheticSession();
 const stored=rememberApprovedFact(initial,{id:"f1",question:"What is the fictional town called?",answer:"Neral"});
 assert.equal(exactFactAnswer(initial,"What is the fictional town called?"),null);
 assert.deepEqual(exactFactAnswer(stored,"WHAT IS THE FICTIONAL TOWN CALLED"),{text:"Neral",sourceId:"f1"});
 const out=runOfflineFoundation({synthetic:true,mode:"v1-standard",prompt:"What is the fictional town called?",session:stored});
 assert.equal(out.method,"approved-fact");assert.equal(out.text,"Neral");
 assert.equal(exactFactAnswer(forgetApprovedFact(stored,"f1"),"What is the fictional town called?"),null);
 assert.throws(()=>rememberApprovedFact(stored,{id:"f2",question:"What is the fictional town called?",answer:"Other"}));
 assert.equal(clearSyntheticSession().facts.length,0);
});
test("history is bounded and unknown questions require a model",()=>{
 let session=newSyntheticSession();
 for(let i=0;i<40;i++)session=appendCompletedTurn(session,"Question "+i,"Answer "+i);
 assert.equal(session.history.length,24);assert.equal(session.history[0].content,"Question 28");
 assert.throws(()=>appendCompletedTurn(session,"x".repeat(3001),"answer"));
 const out=runOfflineFoundation({synthetic:true,mode:"v6-ultra-smart",prompt:"Write a complex story",session});
 assert.equal(out.state,"model-required");assert.equal(out.modelCalls,0);assert.equal(out.session,session);
 assert.equal(runOfflineFoundation({synthetic:false,mode:"v1-standard",prompt:"2+2",session}).state,"invalid");
});
