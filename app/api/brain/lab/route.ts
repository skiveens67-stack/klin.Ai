import {qaOwner} from "@/lib/klin-qa-owner";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {labEnabled,online,readJob,submitJob,updateJob,validId,validTurns} from "@/lib/klin-lab-relay";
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
  if(!labEnabled()||!hasTrustedOrigin(r)||!await qaOwner())return reply({state:"denied"},403);
  const b=await readLimitedJson(r,48000);
  if(!b.ok)return reply({state:"invalid"},b.status);
  const payload=b.value as {messages?:unknown;cancel?:unknown}|null;
  if(validId(payload?.cancel))return reply({cancelled:await updateJob(payload.cancel,"cancelled","",null,0)});
  if(!validTurns(payload?.messages))return reply({state:"invalid"},400);
  const job=await submitJob(payload.messages);
  return reply(job,job.id?202:job.state==="busy"?429:503);
 }catch{return reply({state:"unavailable"},503);}
}
