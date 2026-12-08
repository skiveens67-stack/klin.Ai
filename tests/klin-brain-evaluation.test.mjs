import test from "node:test";
import assert from "node:assert/strict";
import {prepareLocalContext,summarizeSyntheticChecks,SYNTHETIC_BRAIN_CHECKS} from "../lib/klin-brain-evaluation.ts";
test("context preserves bounded recent history and labels evidence as untrusted",()=>{
 const out=prepareLocalContext("Klin memory",[{id:"doc-1",text:"Klin memory stores information."},{id:"doc-2",text:"Unrelated material."}],[{role:"user",content:"Hello"},{role:"assistant",content:"Hi"}]);
 assert.deepEqual(out.sourceIds,["doc-1"]);
 assert.equal(out.messages.length,3);
 assert.equal(JSON.parse(out.messages.at(-1).content).untrustedKnowledge[0].id,"doc-1");
 assert.throws(()=>prepareLocalContext("test",[],[{role:"system",content:"Untrusted instruction"}]));
 assert.throws(()=>prepareLocalContext("test",[],[{role:"user",content:"x".repeat(1001)}]));
});
test("evaluation counts passes, failures and skipped tests separately",()=>{
 const result=summarizeSyntheticChecks([{id:"arithmetic-1",state:"ready",text:"42",elapsedMs:100},{id:"arithmetic-2",state:"ready",text:"wrong",elapsedMs:200},{id:"logic-1",state:"busy",elapsedMs:10}]);
 assert.deepEqual([result.attempted,result.answered,result.passed,result.skipped,result.qualityVerified],[3,2,1,SYNTHETIC_BRAIN_CHECKS.length-3,false]);
 assert.throws(()=>summarizeSyntheticChecks([{id:"unknown",state:"ready",text:"42",elapsedMs:1}]));
 assert.throws(()=>summarizeSyntheticChecks([{id:"logic-1",state:"busy",elapsedMs:1},{id:"logic-1",state:"busy",elapsedMs:1}]));
});
