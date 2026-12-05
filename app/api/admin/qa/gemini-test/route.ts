import {NextResponse} from "next/server";
import {qaOwner} from "@/lib/klin-qa-owner";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin} from "@/lib/request-security";
import {QA_PING,geminiPing} from "@/lib/qa-gemini-ping";
import roster from "@/qa/accounts.json";
export const dynamic="force-dynamic";
export const maxDuration=120;
const reply=(b:unknown,status=200)=>NextResponse.json(b,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{
 const owner=await qaOwner(true);if(!owner)return reply({error:"Sign in as the verified QA owner and complete MFA."},403);
 const key=process.env.GEMINI_API_KEY?.trim(),model=process.env.KLIN_GEMINI_MODEL?.trim()||"gemini-3.5-flash-lite";
 if(!key||!/^gemini-[a-z0-9.-]+$/i.test(model))return reply({error:"Gemini runtime not configured."},503);
 const db=createSupabaseAdminClient();
 // Only the original, already-authorized batch. At most one model attempt per row, across all invocations.
 const batch="2344b03f-758e-4efb-a37f-adf97f51684a";
 const {data,error}=await db.from("klin_qa_messages").select("id,worker_id").eq("batch_id",batch).eq("sender_id",owner.id).eq("body",QA_PING).is("received_at",null).is("model_attempted_at",null).is("replied_at",null).order("worker_id").limit(5);
 if(error)return reply({error:"Diagnostic mailbox unavailable."},503);
 let attempted=0,replied=0;
 await Promise.all((data??[]).map(async row=>{
 const role=roster.find(r=>r.id===row.worker_id);if(!role)return;
 const time=new Date().toISOString();
 const claimed=await db.from("klin_qa_messages").update({model_attempted_at:time}).eq("id",row.id).eq("batch_id",batch).eq("sender_id",owner.id).is("received_at",null).is("replied_at",null).is("model_attempted_at",null).select("id").maybeSingle();
 if(claimed.error||!claimed.data)return;
 attempted++;
 const result=await geminiPing(role.id,role.feature,key,model);if(!result)return;
 const now=new Date().toISOString();
 const done=await db.from("klin_qa_messages").update({received_at:now,reply:result,replied_at:now,model_reply_provider:"gemini"}).eq("id",row.id).eq("model_attempted_at",time).is("received_at",null).is("replied_at",null).select("id").maybeSingle();
 if(!done.error&&done.data)replied++;
 }));
 const stats=await db.from("klin_qa_messages").select("worker_id,model_attempted_at,model_reply_provider").eq("batch_id",batch).eq("sender_id",owner.id);
 if(stats.error)return reply({error:"Could not verify stored results."},503);
 const all=stats.data??[];return reply({attempted,replied,totalAttempted:all.filter(m=>m.model_attempted_at).length,totalReplies:all.filter(m=>m.model_reply_provider==="gemini").length,remaining:all.filter(m=>!m.model_attempted_at).length,note:"Gemini service diagnostic only; not authenticated browser accounts or feature testing."});
 }catch{return reply({error:"Gemini diagnostic unavailable."},503);}
}
