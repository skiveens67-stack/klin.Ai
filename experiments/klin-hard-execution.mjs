// A real local executor for a narrow, pure allowlist. No model, shell, network or file writes.
import {createHash} from "node:crypto";
import {planHardWork,reviewHardWork} from "./klin-hard-planner.mjs";
import {verifyArithmetic} from "./klin-hard-reasoning.mjs";
import {verifyCheckpointBytes} from "./klin-hard-resources.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
export function executeHardFixture(input,{signal}={}){
 const plan=planHardWork(input);
 if(!Array.isArray(input.operations)||input.operations.length!==plan.tasks.length)throw Error("Operations required");
 const operations=new Map();
 for(const op of input.operations){
  if(!op||!plan.tasks.some(t=>t.id===op.id)||operations.has(op.id)||!["arithmetic","check-text"].includes(op.tool))throw Error("Unapproved operation");
  if(op.tool==="arithmetic"&&(typeof op.expression!=="string"||op.expression.length>300||typeof op.candidate!=="string"||op.candidate.length>300))throw Error("Arithmetic input");
  if(op.tool==="check-text"&&(typeof op.text!=="string"||!op.text.length||op.text.length>10000||typeof op.sha256!=="string"||!/^[0-9a-f]{64}$/.test(op.sha256)))throw Error("Artifact input");
  operations.set(op.id,{...op});
 }
 const results=[],states=new Map(),tasks=new Map(plan.tasks.map(t=>[t.id,t]));
 for(const wave of plan.waves){
  for(const id of wave){
   if(signal?.aborted||tasks.get(id).dependsOn.some(d=>states.get(d)!=="passed")){
    states.set(id,"skipped");results.push({id,state:"skipped"});continue;
   }
   const op=operations.get(id);let value,state="failed";
   try{
    if(op.tool==="arithmetic"){value=verifyArithmetic({expression:op.expression,candidate:op.candidate});state="passed";}
    else {value={matches:verifyCheckpointBytes(Buffer.from(op.text),op.sha256)};if(value.matches)state="passed";}
   }catch{value={error:"invalid-operation"};}
   states.set(id,state);
   results.push({id,state,value,evidence:hash(JSON.stringify({id,state,value}))});
  }
 }
 const review=reviewHardWork(plan,results);
 return {synthetic:true,state:review.state==="declared-passed"?"fixture-passed":"incomplete",results,review,realModelVerified:false,parallelExecution:false,releaseApproved:false};
}
