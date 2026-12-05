import {NextResponse} from "next/server";
import {qaOwner} from "@/lib/klin-qa-owner";
import {sanitizeQaReport,qaRunId,qaWorkerId,qaDigest} from "@/lib/qa-report-validation";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{if(!await qaOwner())return reply({error:"Owner access required."},403);
 const db=createSupabaseAdminClient();const [reports,revocations]=await Promise.all([db.from("klin_qa_owner_reports").select("run_id,report,imported_at").order("imported_at",{ascending:false}).limit(30),db.from("klin_qa_owner_revocations").select("run_id,tester_id,original_digest,reason,revoked_at").order("revoked_at",{ascending:false}).limit(1770)]);
 if(reports.error||revocations.error)return reply({error:"Private QA storage is not configured."},503);
 return reply({reports:reports.data,revocations:revocations.data});
 }catch{return reply({error:"QA dashboard unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const owner=await qaOwner(true);if(!owner)return reply({error:"Owner access and MFA required to change QA decisions."},403);
 const p=await readLimitedJson(request,100000);if(!p.ok)return reply({error:p.error},p.status);
 const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object")return reply({error:"Invalid input."},400);
 const db=createSupabaseAdminClient();
 if(b.action==="import"){const report=sanitizeQaReport(b.report);if(!report)return reply({error:"Invalid sanitized QA handoff."},400);
 const {error}=await db.from("klin_qa_owner_reports").insert({run_id:report.runId,report,imported_by:owner.id});return error?reply({error:error.code==="23505"?"Run already imported; original is immutable.":"Import unavailable."},error.code==="23505"?409:503):reply({message:"Report imported as owner-supplied evidence."},201);}
 if(b.action!=="revoke"||!qaRunId(b.runId)||!qaWorkerId(b.testerId)||!qaDigest(b.digest)||typeof b.reason!=="string"||!b.reason.trim()||b.reason.length>1000)return reply({error:"Choose a recorded decision and provide a reason."},400);
 const {data,error}=await db.from("klin_qa_owner_reports").select("report").eq("run_id",b.runId).maybeSingle();
 const r=sanitizeQaReport(data?.report);if(error||!r||!r.decisions.some(d=>d.testerId===b.testerId&&d.digest===b.digest))return reply({error:"Original decision not found."},404);
 const result=await db.from("klin_qa_owner_revocations").insert({run_id:b.runId,tester_id:b.testerId,original_digest:b.digest,reason:b.reason.trim(),revoked_by:owner.id});
 if(result.error)return reply({error:result.error.code==="23505"?"Decision already revoked.":"Revocation unavailable."},result.error.code==="23505"?409:503);
 return reply({message:"Decision revoked in owner dashboard. Original preserved. Local runner synchronization is not connected."},201);
 }catch{return reply({error:"QA action unavailable."},503);}
}
