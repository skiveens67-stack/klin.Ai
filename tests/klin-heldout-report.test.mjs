import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {heldout} from "../experiments/klin-heldout-cases.mjs";
import {instruction,evaluationSummary,readEvaluation} from "../experiments/klin-heldout-run.mjs";

test("historical scores preserve the test bank and cannot pass today's policy gate",()=>{
 const {rows}=readEvaluation(new URL("../experiments/results/owner-4b/tuned.jsonl",import.meta.url));
 const result=evaluationSummary(rows);
 assert.equal(result.passed,143);
 assert.equal(result.total,204);
 assert.equal(result.required,194);
 assert.equal(result.currentPolicy,false);
 assert.equal(result.benchmarkPassed,false);
});

test("partial, duplicate and incorrectly graded results do not establish a pass",()=>{
 const digest=value=>createHash("sha256").update(value).digest("hex");
 const manifest={kind:"manifest",count:heldout.length,suiteHash:digest(JSON.stringify(heldout)),policyHash:digest(instruction)};
 const first=heldout[0];
 const row={id:first.id,category:first.category,reply:first.answers[0],finish:"stop",passed:true,firstTokenMs:12,elapsedMs:13};
 const partial=evaluationSummary([manifest,row]);
 assert.equal(partial.currentPolicy,true);
 assert.equal(partial.attempted,1);
 assert.equal(partial.benchmarkPassed,false);
 assert.throws(()=>evaluationSummary([manifest,row,row]),/Invalid evaluation row/);
 assert.throws(()=>evaluationSummary([manifest,{...row,passed:false}]),/Invalid evaluation row/);
});
