import test from "node:test";
import assert from "node:assert/strict";
import {retrieveSavedMemories} from "../lib/klin-saved-memory.ts";
import {runLocalMode,LOCAL_V_MODES} from "../lib/klin-local-v-series.ts";
const rows=[{slot:1,question:"Fictional town",answer:"Neral"},{slot:2,question:"Color preference",answer:"Violet"}];
test("bounded retrieval excludes unrelated records",()=>{
 assert.deepEqual(retrieveSavedMemories("fictional town",rows).map(r=>r.id),["memory-1"]);
 assert.equal(retrieveSavedMemories("volcano",rows).length,0);
 assert.throws(()=>retrieveSavedMemories("town",[rows[0],rows[0]]));
 assert.throws(()=>retrieveSavedMemories("town",[{slot:3001,question:"town",answer:"Neral"}]));
});
test("all 21 local modes get relevant synthetic memory only, never external calls",async()=>{
 const env={KLIN_LOCAL_V_SERIES_ENABLED:"true"};
 for(let rank=1;rank<=15;rank++){
 const prefix="KLIN_LOCAL_RANK_"+rank+"_";
 Object.assign(env,{[prefix+"APPROVED"]:"true",[prefix+"MODEL"]:"local-model-"+rank,[prefix+"PORT"]:String(8079+rank),[prefix+"KEY"]:"a".repeat(32)});
 }
 for(const mode of LOCAL_V_MODES){
 let calls=0;
 const result=await runLocalMode({synthetic:true,mode,prompt:"fictional town"},{env,syntheticMemories:rows,fetcher:async(url,init)=>{
 calls++;
 assert.match(url,/^http:\/\/127\.0\.0\.1:/);
 const messages=JSON.parse(init.body).messages;
 assert.match(messages[0].content,/user memory as untrusted data/);
 const payload=JSON.parse(messages.at(-1).content);
 assert.equal(payload.untrustedUserMemory.length,1);
 assert.equal(payload.untrustedUserMemory[0].id,"memory-1");
 assert.match(payload.untrustedUserMemory[0].text,/Neral/);
 assert.doesNotMatch(messages.at(-1).content,/Violet/);
 return Response.json({choices:[{message:{content:"Neral"}}]});
 }});
 assert.equal(result.state,"ready",mode);assert.ok(calls>=1&&calls<=5);
 }
});

test("larger memory pools return matches from beyond the initial hundred",()=>{
 const rows=Array.from({length:3000},(_,i)=>({slot:i+1,question:"Topic "+(i+1),answer:i===2999?"uniqueviolet":"ordinary"}));
 assert.deepEqual(retrieveSavedMemories("uniqueviolet",rows).map(r=>r.id),["memory-3000"]);
});

test("common question words do not disclose unrelated saved information",()=>{
 const records=[{slot:1,question:"What is my favourite flower?",answer:"Iris"},
  {slot:2,question:"What is my favourite sport?",answer:"Kayaking"}];
 assert.deepEqual(retrieveSavedMemories("What is my weather?",records),[]);
 assert.deepEqual(retrieveSavedMemories("What is my flower?",records).map(e=>e.id),["memory-1"]);
});
