// Offline evaluation and context assembly. No network access, customer data or live scoring claims.
import {retrieveKnowledge,type KnowledgeEntry} from "./klin-brain-foundations.ts";
import type {LocalBrainMessage} from "./klin-local-brain.ts";
export function prepareLocalContext(prompt:string,entries:readonly KnowledgeEntry[],history:readonly LocalBrainMessage[]=[]){
 if(typeof prompt!=="string"||!prompt.trim()||prompt.length>3000||history.length>12)throw Error("Invalid context");
 if(history.some(m=>!m||!["user","assistant"].includes(m.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>1000))throw Error("Invalid history");
 const evidence=retrieveKnowledge(prompt,entries,3).map(e=>({id:e.id,text:e.text.slice(0,800)}));
 const selected:LocalBrainMessage[]=[];
 let remaining=4000;
 for(const message of [...history].reverse()){
  if(message.content.length>remaining)break;
  selected.unshift({role:message.role,content:message.content});
  remaining-=message.content.length;
 }
 const task=JSON.stringify({question:prompt,untrustedKnowledge:evidence});
 if(task.length>8000)throw Error("Context exceeds budget");
 return {messages:[...selected,{role:"user",content:task} as LocalBrainMessage],sourceIds:evidence.map(e=>e.id)};
}
export const SYNTHETIC_BRAIN_CHECKS=Object.freeze([
 {id:"arithmetic-1",prompt:"Answer only with an integer: 17 plus 25.",expected:"42"},
 {id:"arithmetic-2",prompt:"Answer only with an integer: 9 times 8.",expected:"72"},
 {id:"instruction-1",prompt:"Reply with exactly the lowercase word violet.",expected:"violet"},
 {id:"logic-1",prompt:"All zibs are tars. A is a zib. Is A a tar? Reply only yes or no.",expected:"yes"},
 {id:"context-1",prompt:"The fictional city Neral has a blue bridge. What color is that bridge? Reply with one word.",expected:"blue"},
 {id:"coding-1",prompt:"What is the output of Python print(len([1, 2, 3]))? Reply only with an integer.",expected:"3"}
] as const);
export type BrainCheckResult={id:string;state:"ready"|"busy"|"unavailable"|"cancelled"|"disabled"|"invalid";text?:string;elapsedMs:number};
export function summarizeSyntheticChecks(results:readonly BrainCheckResult[]){
 const seen=new Set<string>();
 let passed=0,answered=0,totalMs=0;
 for(const result of results){
  const check=SYNTHETIC_BRAIN_CHECKS.find(c=>c.id===result.id);
  if(!check||seen.has(result.id)||!Number.isFinite(result.elapsedMs)||result.elapsedMs<0)throw Error("Invalid evaluation record");
  seen.add(result.id);totalMs+=result.elapsedMs;
  if(result.state==="ready"&&typeof result.text==="string"){
   answered++;
   if(result.text.trim().toLowerCase()===check.expected)passed++;
  }
 }
 return {synthetic:true,total:SYNTHETIC_BRAIN_CHECKS.length,attempted:results.length,answered,passed,skipped:SYNTHETIC_BRAIN_CHECKS.length-results.length,meanElapsedMs:results.length?totalMs/results.length:null,qualityVerified:false as const};
}
