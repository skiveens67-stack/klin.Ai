// Synthetic only. The operator must attest installed checkpoints separately.
// No hosted fallback, external actions or customer traffic.
import {askLocalBrain,localBrainConfig} from "../lib/klin-local-brain.ts";
import {LOCAL_V_MODES,planLocalMode} from "../lib/klin-local-v-series.ts";
import {KLIN_V7_SAFETY_POLICY} from "../lib/klin-v7-safety.ts";
import {reviewCandidateAnswers,verifyArithmetic} from "./klin-hard-reasoning.mjs";
const specialties=new Set(["general","coding","analysis","complex"]);
export async function coordinateHardBrain(input,{slots=[],fetcher,signal,deadlineMs=120000}={}){
 const fail=(state,calls=0)=>({state,calls,externalFallback:false,qualityVerified:false});
 if(input?.synthetic!==true||!LOCAL_V_MODES.includes(input.mode)||typeof input.prompt!=="string"||!input.prompt.trim()||input.prompt.length>3000||!specialties.has(input.task)||!Number.isSafeInteger(deadlineMs)||deadlineMs<100||deadlineMs>120000)return fail("invalid");
 if(signal?.aborted)return fail("cancelled");
 if(!Array.isArray(slots)||slots.length>15)return fail("invalid");
 const ranks=new Set(),ports=new Set(),digests=new Set();
 for(const s of slots){
  if(!s||s.approved!==true||!Number.isInteger(s.rank)||s.rank<1||s.rank>15||ranks.has(s.rank)||typeof s.port!=="string"||!/^80(?:8[0-9]|9[0-9])$/.test(s.port)||ports.has(s.port)||typeof s.key!=="string"||typeof s.model!=="string"||!specialties.has(s.specialty)||typeof s.checkpoint!=="string"||!/^[a-f0-9]{64}$/.test(s.checkpoint)||digests.has(s.checkpoint)||!localBrainConfig({KLIN_LOCAL_BRAIN_ENABLED:"true",KLIN_LOCAL_BRAIN_MODEL:s.model,KLIN_LOCAL_BRAIN_PORT:s.port,KLIN_LOCAL_BRAIN_KEY:s.key}))return fail("invalid");
  ranks.add(s.rank);ports.add(s.port);digests.add(s.checkpoint);
 }
 const selected=planLocalMode(input.mode,slots,input.task);
 const expected=/^(v6|x1)-/.test(input.mode)?input.mode.endsWith("ultra-smart")?5:input.mode.endsWith("ultra")?4:3:1;
 if(selected.length!==expected)return fail("unavailable");
 const deadline=AbortSignal.timeout(deadlineMs),boundedSignal=signal?AbortSignal.any([signal,deadline]):deadline;
 const system={role:"system",content:KLIN_V7_SAFETY_POLICY+"\nGive a direct independent answer to the synthetic question. Do not claim to execute external actions."};
 let calls=0;
 // At most five independent requests; each uses a distinct approved loopback slot.
 const results=await Promise.all(selected.map(async s=>{
  if(boundedSignal.aborted)return {state:"cancelled"};
  calls++;
  const r=await askLocalBrain([system,{role:"user",content:input.prompt}],{env:{KLIN_LOCAL_BRAIN_ENABLED:"true",KLIN_LOCAL_BRAIN_MODEL:s.model,KLIN_LOCAL_BRAIN_PORT:s.port,KLIN_LOCAL_BRAIN_KEY:s.key},fetcher,signal:boundedSignal});
  return {...r,rank:s.rank,checkpoint:s.checkpoint};
 }));
 if(boundedSignal.aborted)return fail("cancelled",calls);
 if(results.some(r=>r.state!=="ready"||typeof r.text!=="string"||r.text.length>4000))return fail("unavailable",calls);
 if(expected===1)return {...fail("answered",calls),answer:results[0].text,agreement:null};
 const agreement=reviewCandidateAnswers(results.map(r=>({id:"rank-"+r.rank,approved:true,checkpoint:r.checkpoint,answer:r.text})));
 return {...fail(agreement.state,calls),answer:agreement.answer,agreement};
}
// Explicit arithmetic only: caller supplies the expression, not an inferred word-problem translation.
export function correctHardArithmetic(expression,answer){return verifyArithmetic({expression,candidate:answer});}
