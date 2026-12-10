import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const fields="id,transaction_reference,status,decision_reason,created_at,updated_at";
export async function GET(){try{
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();
 const [rejected,appeals]=await Promise.all([db.from("klin_profile_media").select("id,mime_type,reason,reviewed_at").eq("user_id",user.id).eq("status","rejected").not("reviewed_by","is",null).order("created_at",{ascending:false}).limit(50),db.from("klin_appeals").select(fields).eq("appellant_user_id",user.id).eq("appeal_type","moderation").like("transaction_reference","profile-media:%").order("created_at",{ascending:false}).limit(100)]);
 if(rejected.error||appeals.error)throw Error("Storage unavailable");return reply({rejected:rejected.data??[],appeals:appeals.data??[]});
 }catch{return reply({error:"Appeal service is unavailable."},503);}}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const p=await readLimitedJson(request,8192);if(!p.ok)return reply({error:p.error},p.status);
 const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["mediaId","reason"].includes(k))||!uuid(b.mediaId)||typeof b.reason!=="string"||b.reason.trim().length<10||b.reason.length>3000)return reply({error:"Choose a rejected submission and provide a reason of 10–3,000 characters."},400);
 const db=createSupabaseAdminClient();
 const {data:existing,error:existingError}=await db.from("klin_appeals").select("id,status,evidence,updated_at").eq("id",b.mediaId).eq("appellant_user_id",user.id).eq("appeal_type","moderation").eq("transaction_reference","profile-media:"+b.mediaId).maybeSingle();
 if(existingError)throw Error("Storage unavailable");
 if(existing){
  if(existing.status!=="evidence_requested")return reply({error:"An appeal already exists for this submission."},409);
  if(!Array.isArray(existing.evidence)||existing.evidence.length>=10)return reply({error:"Evidence limit reached. Contact support."},409);
  const {data,error:write}=await db.from("klin_appeals").update({evidence:[...existing.evidence,{reason:b.reason.trim(),submittedAt:new Date().toISOString()}],status:"submitted",updated_at:new Date().toISOString()}).eq("id",existing.id).eq("appellant_user_id",user.id).eq("status","evidence_requested").eq("updated_at",existing.updated_at).select(fields).maybeSingle();
  if(write)throw Error("Storage unavailable");if(!data)return reply({error:"Appeal changed. Refresh and try again."},409);return reply({appeal:data},200);
 }
 const {data:media,error:lookup}=await db.from("klin_profile_media").select("id,reviewed_by,reviewed_at,status").eq("id",b.mediaId).eq("user_id",user.id).eq("status","rejected").maybeSingle();
 if(lookup)throw Error("Storage unavailable");if(!media||!media.reviewed_by||!media.reviewed_at)return reply({error:"Eligible moderation decision not found."},404);
 // One appeal per immutable media submission: primary-key uniqueness prevents concurrent duplicates.
 const reference="profile-media:"+media.id;
 const {data,error:write}=await db.from("klin_appeals").insert({id:media.id,transaction_reference:reference,appellant_user_id:user.id,respondent_user_id:media.reviewed_by,appeal_type:"moderation",status:"submitted",evidence:[{reason:b.reason.trim(),originalReviewer:media.reviewed_by,originalReviewedAt:media.reviewed_at}]}).select(fields).single();
 if(write?.code==="23505")return reply({error:"An appeal already exists for this submission."},409);
 if(write||!data)throw Error("Storage unavailable");return reply({appeal:data},201);
 }catch{return reply({error:"Could not submit appeal."},503);}
}
