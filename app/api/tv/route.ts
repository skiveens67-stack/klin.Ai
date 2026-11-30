import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin, readLimitedJson } from "@/lib/request-security";

export const dynamic="force-dynamic";
const paidPlans=["plus","pro","creator","galaxy","studio_pro","family_fortress","developer","merchant_enterprise","ultimate","business","enterprise","builder_starter","builder_pro","builder_business"];
const formats=["anime","series","movie","short"];
const fields="id,title,format,synopsis,episode,status,asset_id,created_at";
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function paid(userId:string){
 const db=createSupabaseAdminClient();
 const {data,error}=await db.from("subscriptions").select("id").eq("user_id",userId).eq("status","active").in("plan_code",paidPlans).not("provider_subscription_id","is",null).gt("current_period_end",new Date().toISOString()).limit(1);
 if(error)throw error;return Boolean(data?.length);
}
const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request){
 try{
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();const watch=new URL(request.url).searchParams.get("watch");
 if(watch){
 if(!uuid(watch))return reply({error:"Invalid title."},400);
 const {data:film}=await db.from("klin_tv_titles").select("asset_id,owner_user_id,status").eq("id",watch).maybeSingle();
 if(!film||film.status!=="published")return reply({error:"This title is not available to watch."},404);
 const {data:asset}=await db.from("media_assets").select("storage_bucket,storage_path,content_type,status,user_id").eq("id",film.asset_id).eq("user_id",film.owner_user_id).maybeSingle();
 if(!asset||asset.status!=="uploaded"||asset.storage_bucket!=="klin-user-assets"||!["video/mp4","video/webm"].includes(asset.content_type))return reply({error:"Video unavailable."},404);
 const {data:signed,error:signError}=await db.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path,7200);
 if(signError||!signed)return reply({error:"Playback is temporarily unavailable."},503);
 return reply({url:signed.signedUrl});
 }
 const [catalog,mine,assets,entitled]=await Promise.all([
 db.from("klin_tv_titles").select("id,title,format,synopsis,episode,created_at").eq("status","published").order("created_at",{ascending:false}).limit(100),
 db.from("klin_tv_titles").select(fields).eq("owner_user_id",user.id).order("created_at",{ascending:false}).limit(100),
 db.from("media_assets").select("id,content_type,size_bytes,created_at").eq("user_id",user.id).eq("asset_type","video").eq("status","uploaded").in("content_type",["video/mp4","video/webm"]).order("created_at",{ascending:false}).limit(100),paid(user.id)]);
 if(catalog.error||mine.error||assets.error)return reply({error:"Klin TV could not load."},503);
 return reply({catalog:catalog.data??[],mine:mine.data??[],assets:assets.data??[],paid:entitled});
 }catch{return reply({error:"Klin TV is temporarily unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted request origin."},403);
 try{
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const parsed=await readLimitedJson(request,8192);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const body=parsed.value as Record<string,unknown>|null;if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Invalid request."},400);
 const db=createSupabaseAdminClient();
 if(body.action==="withdraw"){
 if(!uuid(body.id))return reply({error:"Select a title."},400);
 const {data,error:write}=await db.from("klin_tv_titles").update({status:"withdrawn"}).eq("id",body.id).eq("owner_user_id",user.id).select("id").maybeSingle();
 return write||!data?reply({error:"Title not found."},404):reply({message:"Title withdrawn."});
 }
 if(!await paid(user.id))return reply({error:"An active paid Klin plan is required for movie and TV creation."},403);
 if(body.action==="create"){
 const title=typeof body.title==="string"?body.title.trim():"";const synopsis=typeof body.synopsis==="string"?body.synopsis.trim():"";const episode=body.episode??1;
 if(!title||title.length>120||typeof body.format!=="string"||!formats.includes(body.format)||synopsis.length>4000||typeof episode!=="number"||!Number.isInteger(episode)||episode<1||episode>9999)return reply({error:"Enter a title, format, and valid episode number."},400);
 const {error:write}=await db.from("klin_tv_titles").insert({owner_user_id:user.id,title,format:body.format,synopsis,episode});
 if(write)return reply({error:"Could not save title."},503);
 return reply({message:"Production draft saved. AI video rendering is not enabled yet."},201);
 }
 if(body.action==="submit"){
 if(!uuid(body.id)||!uuid(body.asset_id)||body.rights!==true)return reply({error:"Choose a draft and your uploaded video, and confirm publishing rights."},400);
 const {data:asset}=await db.from("media_assets").select("id").eq("id",body.asset_id).eq("user_id",user.id).eq("asset_type","video").eq("status","uploaded").in("content_type",["video/mp4","video/webm"]).maybeSingle();
 if(!asset)return reply({error:"Upload and confirm your own video first."},400);
 const {data,error:write}=await db.from("klin_tv_titles").update({asset_id:asset.id,status:"pending"}).eq("id",body.id).eq("owner_user_id",user.id).eq("status","draft").select("id").maybeSingle();
 if(write||!data)return reply({error:"Draft not found or already submitted."},409);
 return reply({message:"Submitted for review. Only approved, published videos can be watched."},202);
 }
 return reply({error:"Unknown action."},400);
 }catch{return reply({error:"Klin TV request failed."},503);}
}
