import {NextResponse} from "next/server";
import {qaOwner} from "@/lib/klin-qa-owner";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(b:unknown,status=200)=>NextResponse.json(b,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function GET(){
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();const {data,error:read}=await db.from("klin_shared_art").select("id,title").is("revoked_at",null).order("reviewed_at",{ascending:false}).limit(100);if(read)return reply({error:"Shared library unavailable."},503);
 return reply({art:data??[]});
 }catch{return reply({error:"Shared library unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const owner=await qaOwner(true);if(!owner)return reply({error:"Owner and MFA required."},403);
 const p=await readLimitedJson(request,4096);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;if(!b)return reply({error:"Invalid request."},400);const db=createSupabaseAdminClient();
 if(b.action==="revoke"&&uuid(b.id)){const r=await db.from("klin_shared_art").update({revoked_at:new Date().toISOString()}).eq("id",b.id).eq("source_user_id",owner.id).is("revoked_at",null).select("id").maybeSingle();return r.error||!r.data?reply({error:"Shared art unavailable."},404):reply({message:"Future shared access revoked; previously saved copies cannot be recalled."});}
 if(b.action!=="publish"||!uuid(b.imageId)||typeof b.title!=="string"||!b.title.trim()||b.title.length>100||b.reviewed!==true||b.rightsConfirmed!==true)return reply({error:"Review your own original image and confirm sharing rights and privacy."},400);
 const image=await db.from("klin_media_generations").select("id").eq("id",b.imageId).eq("user_id",owner.id).eq("kind","image").eq("state","ready").maybeSingle();if(image.error||!image.data)return reply({error:"Owned ready image not found."},404);
 const r=await db.from("klin_shared_art").insert({source_user_id:owner.id,source_image_id:b.imageId,title:b.title.trim()});return r.error?reply({error:"Unable to publish, or already shared."},409):reply({message:"Approved artwork shared across Klin accounts."},201);
 }catch{return reply({error:"Sharing action unavailable."},503);}
}
