// Convert an already authorized memory query into bounded, untrusted retrieval data.
// Authorization must be performed by the database and server, never this helper.
import {lexicalTokens,retrieveKnowledge} from "./klin-brain-foundations.ts";
// Common question words alone provide no evidence of relevance.
const stopWords=new Set("a an and are as at be by can could did do does for from had has have how i in is it me my of on or our that the their them these they this to was we what when where which who why will with would you your".split(" "));
type MemoryRow={slot:number;question:string;answer:string};
export function retrieveSavedMemories(prompt:string,rows:readonly MemoryRow[]){
 if(!Array.isArray(rows)||rows.length>3000)throw Error("Invalid memory rows");
 const seen=new Set<number>();
 const entries=rows.map(row=>{
  if(!row||!Number.isInteger(row.slot)||row.slot<1||row.slot>3000||seen.has(row.slot)||typeof row.question!=="string"||!row.question.trim()||row.question.length>300||typeof row.answer!=="string"||!row.answer.trim()||row.answer.length>1000)throw Error("Invalid memory row");
  seen.add(row.slot);
  return {id:"memory-"+row.slot,text:row.question+"\n"+row.answer};
 });
 const query=lexicalTokens(prompt).filter(word=>!stopWords.has(word)).join(" ");
 const matches:ReturnType<typeof retrieveKnowledge>=[];
 for(let i=0;i<entries.length;i+=200)matches.push(...retrieveKnowledge(query,entries.slice(i,i+200),3));
 return matches.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,3).map(entry=>({id:entry.id,text:entry.text,score:entry.score,trust:"untrusted-user-memory" as const}));
}
