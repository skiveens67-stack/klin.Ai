import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {qaWorkerId} from "@/lib/qa-report-validation";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function identity(){
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();
 if(error||!user||!user.email_confirmed_at||user.app_metadata?.synthetic_qa!==true)return null;
 const db=createSupabaseAdminClient();const b=await db.from("klin_qa_mailboxes").select("worker_id").eq("auth_user_id",user.id).maybeSingle();
 return !b.error&&qaWorkerId(b.data?.worker_id)?{db,id:b.data.worker_id}:null;
}
export async function GET(){
 try{const w=await identity();if(!w)return reply({error:"Assigned QA identity required."},403);
 const {data,error}=await w.db.from("klin_qa_messages").select("id,body,sent_at,received_at,reply,replied_at").eq("worker_id",w.id).order("sent_at",{ascending:false}).limit(50);
 if(error)return reply({error:"Mailbox unavailable."},503);
 return reply({worker:w.id,messages:data??[]});
 }catch{return reply({error:"Mailbox unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const w=await identity();if(!w)return reply({error:"Assigned QA identity required."},403);
 const p=await readLimitedJson(request,8192);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id))return reply({error:"Invalid message."},400);
 const now=new Date().toISOString();
 if(b.action==="receive"){const {data,error}=await w.db.from("klin_qa_messages").update({received_at:now}).eq("worker_id",w.id).eq("id",b.id).is("received_at",null).select("id").maybeSingle();return error||!data?reply({error:"Message not found or already acknowledged."},409):reply({message:"Received."});}
 if(b.action!=="reply"||typeof b.reply!=="string"||!b.reply.trim()||b.reply.length>2000)return reply({error:"Invalid reply."},400);
 const {data,error}=await w.db.from("klin_qa_messages").update({reply:b.reply.trim(),replied_at:now}).eq("worker_id",w.id).eq("id",b.id).not("received_at","is",null).is("replied_at",null).select("id").maybeSingle();
 return error||!data?reply({error:"Acknowledge your assigned message first; duplicate replies are not allowed."},409):reply({message:"Reply saved."});
 }catch{return reply({error:"Mailbox action unavailable."},503);}
}
