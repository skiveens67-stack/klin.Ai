import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(){
 try{
  const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();
  if(error||!user)return reply({error:"Sign in required."},401);
  const db=createSupabaseAdminClient();
  const [reports,remainder]=await Promise.all([
   db.from("klin_bug_reports").select("id,title,area,status,severity,reward_cents,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
   db.from("klin_bug_reward_remainders").select("cents").eq("user_id",user.id).maybeSingle()
  ]);
  if(reports.error||remainder.error)return reply({error:"Bug reporting is not enabled on this deployment."},503);
  return reply({reports:reports.data??[],pendingCents:remainder.data?.cents??0});
 }catch{return reply({error:"Bug report service unavailable."},503)}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 const input=await readLimitedJson(request,20000);if(!input.ok)return reply({error:input.error},input.status);
 if(!input.value||typeof input.value!=="object"||Array.isArray(input.value))return reply({error:"Invalid report."},400);
 const b=input.value as Record<string,unknown>;
 if(Object.keys(b).some(k=>!["title","details","area"].includes(k))||typeof b.title!=="string"||typeof b.details!=="string"||typeof b.area!=="string")return reply({error:"Invalid report fields."},400);
 const title=b.title.trim(),details=b.details.trim(),area=b.area.trim();
 if(title.length<5||title.length>120||details.length<20||details.length>4000||!area||area.length>80)return reply({error:"Enter a title, affected feature and at least 20 characters of reproduction steps."},400);
 try{
  const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();
  if(error||!user)return reply({error:"Sign in required."},401);
  if(!user.email_confirmed_at)return reply({error:"Verify your email before submitting reports."},403);
  const db=createSupabaseAdminClient();const result=await db.rpc("klin_submit_bug",{p_user:user.id,p_title:title,p_details:details,p_area:area});
  if(result.error)return reply({error:result.error.message.includes("BUG_REPORT_LIMIT")?"Maximum five reports per 24 hours.":"Bug report service unavailable."},result.error.message.includes("BUG_REPORT_LIMIT")?429:503);
  return reply({id:result.data,status:"pending"},201);
 }catch{return reply({error:"Bug report service unavailable."},503)}
}
