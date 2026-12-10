import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const fields="id,transaction_reference,appellant_user_id,evidence,status,created_at";
async function reviewer(){const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user||!(process.env.KLIN_MODERATOR_USER_IDS??"").split(",").map(v=>v.trim()).includes(user.id))return null;const {data}=await auth.auth.mfa.getAuthenticatorAssuranceLevel();return data?.currentLevel==="aal2"?user:null;}
export async function GET(){try{const user=await reviewer();if(!user)return reply({error:"Moderator MFA required."},403);const {data,error}=await createSupabaseAdminClient().from("klin_appeals").select(fields).eq("appeal_type","moderation").like("transaction_reference","profile-media:%").eq("status","submitted").neq("respondent_user_id",user.id).neq("appellant_user_id",user.id).order("created_at").limit(50);if(error)throw Error();return reply({appeals:data??[]});}catch{return reply({error:"Appeal review unavailable."},503);}}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const user=await reviewer();if(!user)return reply({error:"Moderator MFA required."},403);const p=await readLimitedJson(request,8192);if(!p.ok)return reply({error:p.error},p.status);
 const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["id","decision","reason"].includes(k))||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)||!["denied","evidence_requested"].includes(String(b.decision))||typeof b.reason!=="string"||b.reason.trim().length<10||b.reason.length>3000)return reply({error:"Choose a decision and provide a reason of 10–3,000 characters."},400);
 // Do not publish content or issue refunds from an appeal. Escalation only.
 const now=new Date().toISOString();const {data,error}=await createSupabaseAdminClient().from("klin_appeals").update({status:b.decision,human_decision_by:user.id,human_decision_at:now,decision_reason:b.reason.trim(),updated_at:now}).eq("id",b.id).eq("appeal_type","moderation").eq("transaction_reference","profile-media:"+b.id).eq("status","submitted").neq("respondent_user_id",user.id).neq("appellant_user_id",user.id).select("id,status").maybeSingle();
 if(error)throw Error();if(!data)return reply({error:"Appeal unavailable or independent review is required."},409);return reply({appeal:data,message:"Review recorded. Content remains unpublished."});
 }catch{return reply({error:"Could not record appeal review."},503);}
}
