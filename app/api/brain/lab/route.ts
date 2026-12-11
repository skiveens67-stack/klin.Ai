import {qaOwner} from "@/lib/klin-qa-owner";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {labEnabled,online,readJob,submitJob,updateJob,validId,validTurns} from "@/lib/klin-lab-relay";
import {loadOwnBrainMemories} from "@/lib/klin-memory-server";
import type {LabMemory} from "@/lib/klin-lab-memory";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(r:Request){
 try{
  if(!labEnabled()||!await qaOwner())return reply({state:"denied"},403);
  const id=new URL(r.url).searchParams.get("id");
  if(id&&!validId(id))return reply({state:"invalid"},400);
  return reply(id?await readJob(id):{state:await online()?"online":"offline"});
 }catch{return reply({state:"unavailable"},503);}
}
export async function POST(r:Request){
 try{
  if(!labEnabled()||!hasTrustedOrigin(r))return reply({state:"denied"},403);
  const owner=await qaOwner();
  if(!owner)return reply({state:"denied"},403);
  const b=await readLimitedJson(r,48000);
  if(!b.ok)return reply({state:"invalid"},b.status);
  const payload=b.value as {messages?:unknown;cancel?:unknown;useSavedMemory?:unknown}|null;
  if(validId(payload?.cancel))return reply({cancelled:await updateJob(payload.cancel,"cancelled","",null,0)});
  if(!validTurns(payload?.messages)||Object.keys(payload).some(key=>!["messages","useSavedMemory"].includes(key))||
     (payload.useSavedMemory!==undefined&&typeof payload.useSavedMemory!=="boolean"))return reply({state:"invalid"},400);
  let memories:LabMemory[]=[];
  if(payload.useSavedMemory){
   const loaded=await loadOwnBrainMemories(payload.messages.at(-1)!.content,owner.id);
   if(loaded.state!=="ready")return reply({state:"Saved memory is unavailable. Retry or turn off saved memory."},503);
   memories=loaded.evidence.map(({id,text})=>({id,text:text.slice(0,1000)}));
  }
  const job=await submitJob(payload.messages,memories);
  return reply(job.id?{...job,matchedMemories:memories.length}:job,job.id?202:job.state==="busy"?429:503);
 }catch{return reply({state:"unavailable"},503);}
}
