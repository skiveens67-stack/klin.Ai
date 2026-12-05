import {NextResponse} from "next/server";
import {qaOwner} from "@/lib/klin-qa-owner";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {qaWorkerId} from "@/lib/qa-report-validation";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{if(!await qaOwner())return reply({error:"Owner access required."},403);
 const db=createSupabaseAdminClient();const [workers,messages]=await Promise.all([db.from("klin_qa_mailboxes").select("worker_id,auth_user_id"),db.from("klin_qa_messages").select("id,batch_id,worker_id,body,sent_at,received_at,reply,replied_at").order("sent_at",{ascending:false}).limit(590)]);
 if(workers.error||messages.error)return reply({error:"QA mailbox unavailable."},503);
 return reply({workers:(workers.data??[]).map(w=>({worker_id:w.worker_id,authenticatedIdentityBound:!!w.auth_user_id})),messages:messages.data??[]});
 }catch{return reply({error:"QA mailbox unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const owner=await qaOwner(true);if(!owner)return reply({error:"Owner access and MFA required."},403);
 const p=await readLimitedJson(request,4096);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b.body!=="string"||!b.body.trim()||b.body.length>1000||!(b.worker==="all"||qaWorkerId(b.worker)))return reply({error:"Choose a QA worker and message."},400);
 const db=createSupabaseAdminClient();const {data,error}=await db.from("klin_qa_mailboxes").select("worker_id");if(error||data.length!==59)return reply({error:"QA roster incomplete."},503);
 const targets=data.filter(w=>b.worker==="all"||w.worker_id===b.worker);const batch=crypto.randomUUID();
 const result=await db.from("klin_qa_messages").insert(targets.map(w=>({batch_id:batch,worker_id:w.worker_id,sender_id:owner.id,body:(b.body as string).trim()})));
 if(result.error)return reply({error:"Message could not be queued."},503);
 return reply({message:"Queued for "+targets.length+" workers. Delivery requires authenticated worker retrieval.",batchId:batch,queued:targets.length},201);
 }catch{return reply({error:"Unable to queue message."},503);}
}
