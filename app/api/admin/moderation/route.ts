import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin,readLimitedJson } from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function moderator(){
 const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();
 const allow=(process.env.KLIN_MODERATOR_USER_IDS??"").split(",").map(x=>x.trim()).filter(Boolean);
 if(error||!user||!allow.includes(user.id))return null;
 const {data}=await db.auth.mfa.getAuthenticatorAssuranceLevel();return data?.currentLevel==="aal2"?user:null;
}
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export async function GET(request:Request){
 try{const user=await moderator();if(!user)return reply({error:"Authorized Klin moderator access and MFA required."},403);
 const db=createSupabaseAdminClient();const id=new URL(request.url).searchParams.get("preview");
 if(id){if(!uuid(id))return reply({error:"Invalid submission."},400);
 const {data,error}=await db.from("klin_profile_media").select("storage_path,mime_type,status").eq("id",id).eq("status","pending").maybeSingle();
 if(error||!data||!data.storage_path.startsWith("klin-moderated/profile/"))return reply({error:"Pending submission not found."},404);
 const signed=await db.storage.from("klin-user-assets").createSignedUrl(data.storage_path,120);
 if(!signed.data?.signedUrl)return reply({error:"Preview unavailable."},503);
 return reply({url:signed.data.signedUrl,mime_type:data.mime_type});}
 const {data,error}=await db.from("klin_profile_media").select("id,user_id,mime_type,status,created_at").eq("status","pending").order("created_at").limit(100);
 if(error)throw error;return reply({submissions:data??[]});
 }catch{return reply({error:"Moderation unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const user=await moderator();if(!user)return reply({error:"Authorized moderator access and MFA required."},403);
 const parsed=await readLimitedJson(request,4096);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const b=parsed.value as Record<string,unknown>|null;
 if(!b||!uuid(b.id)||!["approved","rejected"].includes(String(b.decision))||b.reviewed!==true)return reply({error:"Review the complete file before deciding."},400);
 const reason=typeof b.reason==="string"?b.reason.trim().slice(0,300):"";
 if(b.decision==="rejected"&&!reason)return reply({error:"Provide a rejection reason."},400);
 const db=createSupabaseAdminClient();
 const {data,error}=await db.from("klin_profile_media").update({status:b.decision,reviewed_by:user.id,reviewed_at:new Date().toISOString(),reason:reason||null}).eq("id",b.id).eq("status","pending").neq("user_id",user.id).select("id").maybeSingle();
 if(error||!data)return reply({error:"Submission unavailable, already reviewed, or belongs to you."},409);
 return reply({message:"Moderation decision saved."});
 }catch{return reply({error:"Unable to save moderation decision."},503);}
}
