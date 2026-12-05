import test from "node:test";
import assert from "node:assert/strict";
import {estimateBuild} from "../lib/project-estimator.ts";
import {researchAssignment,RESEARCH_TOPICS} from "../qa/research-assignments.mjs";
import {sanitizeQaReport} from "../lib/qa-report-validation.ts";
test("all six builder categories produce finite monotonic quotes",()=>{for(const project_type of RESEARCH_TOPICS){const base=estimateBuild({project_type,feature_count:0,integrations_count:0,asset_count:0});const bigger=estimateBuild({project_type,feature_count:6,integrations_count:2,asset_count:3});assert.ok(Number.isFinite(base.estimated_total_usd));assert.ok(bigger.estimated_hours>=base.estimated_hours);assert.ok(bigger.estimated_hours<=100);}});
test("all 59 workers rotate across six research topics with no external actions",()=>{for(let i=1;i<=59;i++){const worker="qa-"+String(i).padStart(2,"0");const assignments=Array.from({length:6},(_,cycle)=>researchAssignment(worker,cycle));assert.equal(new Set(assignments.map(a=>a.topic)).size,6);assert.ok(assignments.every(a=>a.prohibited.includes("posting")&&a.status==="research-source-not-connected"));}});
test("report sanitizer rejects fabricated worker IDs and strips arbitrary data",()=>{const r={runId:"2026-12-05T01-00-00-000Z",synthetic:true,workers:[{testerId:"qa-01",status:"blocked",token:"private"}],decisions:[{testerId:"qa-01",decision:"NO",digest:"a".repeat(64)}]};assert.ok(sanitizeQaReport(r));assert.ok(!JSON.stringify(sanitizeQaReport(r)).includes("private"));assert.equal(sanitizeQaReport({...r,workers:[{testerId:"qa-60"}]}),null);});
