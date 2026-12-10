import {expectedModel,probeTurns,readJob,submitJob,takeJob,updateJob,validId,workerAuthorized} from "@/lib/klin-lab-relay";
import {readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(r:Request){
 if(!workerAuthorized(r.headers.get("Authorization")))return reply({state:"denied"},403);
 try{
  const parsed=await readLimitedJson(r,48000);
  if(!parsed.ok)return reply({state:"invalid"},parsed.status);
  const b=parsed.value as Record<string,unknown>|null;
  if(!b)return reply({state:"invalid"},400);
  if(b.action==="poll"){
   if(b.checkpoint!==expectedModel.checkpoint||b.parameters!==expectedModel.parameters||b.model!==expectedModel.name)return reply({state:"identity-mismatch"},409);
   return reply({job:await takeJob()});
  }
  if(b.action==="probe")return reply(await submitJob(probeTurns));
  if(!validId(b.id))return reply({state:"invalid"},400);
  if(b.action==="read")return reply(await readJob(b.id));
  const state=b.state;
  if(b.action!=="update"||!(state==="ready"||state==="working"||state==="failed")||typeof b.text!=="string"||b.text.length>16000||
   typeof b.elapsedMs!=="number"||!Number.isFinite(b.elapsedMs)||b.elapsedMs<0||!(b.firstTokenMs===null||typeof b.firstTokenMs==="number"&&Number.isFinite(b.firstTokenMs)&&b.firstTokenMs>=0))return reply({state:"invalid"},400);
  return reply({accepted:await updateJob(b.id,state,b.text,b.firstTokenMs,b.elapsedMs)});
 }catch(e){
  const reason=e instanceof Error&&/^(redis-[a-z0-9-]+|configuration|missing-url|malformed-url|malformed-token)$/.test(e.message)?e.message:"connection";
  return reply({state:"unavailable",reason},503);
 }
}
