// Convert an already authorized memory query into bounded, untrusted retrieval data.
// Authorization must be performed by the database and server, never this helper.
import {retrieveKnowledge} from "./klin-brain-foundations.ts";
type MemoryRow={slot:number;question:string;answer:string};
export function retrieveSavedMemories(prompt:string,rows:readonly MemoryRow[]){
 if(!Array.isArray(rows)||rows.length>100)throw Error("Invalid memory rows");
 const seen=new Set<number>();
 const entries=rows.map(row=>{
  if(!row||!Number.isInteger(row.slot)||row.slot<1||row.slot>100||seen.has(row.slot)||typeof row.question!=="string"||!row.question.trim()||row.question.length>300||typeof row.answer!=="string"||!row.answer.trim()||row.answer.length>1000)throw Error("Invalid memory row");
  seen.add(row.slot);
  return {id:"memory-"+row.slot,text:row.question+"\n"+row.answer};
 });
 return retrieveKnowledge(prompt,entries,3).map(entry=>({id:entry.id,text:entry.text,score:entry.score,trust:"untrusted-user-memory" as const}));
}
