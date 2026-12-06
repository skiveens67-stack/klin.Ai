import {NextResponse} from "next/server";
import {readEvidenceToken} from "@/lib/qa-evidence-token";
import {qaWorkerId} from "@/lib/qa-report-validation";
import {readLimitedJson} from "@/lib/request-security";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const files=["page-1.webm","page-2.webm","mailbox.webm","mailbox.png","route.png","report.json","capacity-console.webm","capacity-console.mp4"];
export async function POST(req:Request){
 try{
  const auth=req.headers.get("authorization")??"";const scope=auth.startsWith("Bearer ")?readEvidenceToken(auth.slice(7)):null;
  if(!scope)return reply({error:"Expired or invalid run transfer authorization."},403);
  const p=await readLimitedJson(req,4096);if(!p.ok)return reply({error:p.error},p.status);
  const b=p.value as Record<string,unknown>|null;
  if(!b||b.runId!==scope.runId||!qaWorkerId(b.workerId)||!files.includes(String(b.file))||b.synthetic!==true)return reply({error:"Invalid evidence scope."},400);
  const path=scope.owner+"/"+scope.runId+"/"+b.workerId+"/"+String(b.file),storage=createSupabaseAdminClient().storage.from("klin-qa-private-evidence");
  if(b.action==="upload"){
   if(typeof b.bytes!=="number"||!Number.isSafeInteger(b.bytes)||b.bytes<1||b.bytes>20971520)return reply({error:"Invalid file size."},400);
   const {data,error}=await storage.createSignedUploadUrl(path,{upsert:false});
   return error||!data?reply({error:"Upload authorization unavailable."},503):reply({url:data.signedUrl});
  }
  if(b.action==="verify"){
   const {data,error}=await storage.createSignedUrl(path,60);
   return error||!data?reply({error:"Evidence unavailable."},404):reply({url:data.signedUrl});
  }
  return reply({error:"Unknown action."},400);
 }catch{return reply({error:"Evidence transfer unavailable."},503);}
}
