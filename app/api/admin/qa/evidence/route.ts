import {NextResponse} from "next/server";
import {issueEvidenceToken} from "@/lib/qa-evidence-token";
import {qaOwner} from "@/lib/klin-qa-owner";
import {qaRunId,qaWorkerId} from "@/lib/qa-report-validation";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const bucket="klin-qa-private-evidence";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{
  const owner=await qaOwner(true);if(!owner)return reply({error:"Owner access and MFA required."},403);
  const p=await readLimitedJson(request,4096);if(!p.ok)return reply({error:p.error},p.status);
  const b=p.value as Record<string,unknown>|null;
  if(b?.action==="transfer-token"&&qaRunId(b.runId)&&b.synthetic===true)return reply({token:issueEvidenceToken(owner.id,b.runId),expiresIn:7200});
  if(!b||!qaRunId(b.runId)||!qaWorkerId(b.workerId)||!["page-1.webm","page-2.webm","mailbox.webm","mailbox.png","route.png","report.json","capacity-console.webm","capacity-console.mp4"].includes(String(b.file)))return reply({error:"Invalid evidence reference."},400);
  const db=createSupabaseAdminClient(),path=owner.id+"/"+b.runId+"/"+b.workerId+"/"+String(b.file),storage=db.storage.from(bucket);
  if(b.action==="upload"){
   if(b.synthetic!==true||typeof b.bytes!=="number"||!Number.isSafeInteger(b.bytes)||b.bytes<1||b.bytes>20971520)return reply({error:"Only synthetic evidence files up to 20 MiB."},400);
   const {data,error}=await storage.createSignedUploadUrl(path,{upsert:false});
   if(error||!data)return reply({error:"Private upload unavailable."},503);
   return reply({path:data.path,token:data.token,bucket,note:"Single object upload; keep token private."});
  }
  if(b.action==="download"){
   const {data,error}=await storage.createSignedUrl(path,60,{download:true});
   return error||!data?reply({error:"Evidence unavailable."},404):reply({url:data.signedUrl,expiresIn:60});
  }
  return reply({error:"Unknown action."},400);
 }catch{return reply({error:"Private evidence service unavailable."},503);}
}
