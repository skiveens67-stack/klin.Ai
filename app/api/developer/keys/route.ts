import {NextResponse} from "next/server";
import {randomBytes,createHash} from "node:crypto";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const fields="id,name,prefix,created_at,expires_at,revoked_at,last_used_at";
export async function GET(){try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);const {data,error:read}=await createSupabaseAdminClient().from("klin_api_keys").select(fields).eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);if(read)throw Error();return reply({keys:data??[]});}catch{return reply({error:"API key management is unavailable."},503)}}
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);const p=await readLimitedJson(request,2048);if(!p.ok)return reply({error:p.error},p.status);const body=p.value as Record<string,unknown>|null;if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Invalid request."},400);const db=createSupabaseAdminClient();
 if(body.action==="revoke"){if(typeof body.id!=="string"||! /^[a-f0-9-]{36}$/i.test(body.id))return reply({error:"Invalid key ID."},400);const {data,error}=await db.from("klin_api_keys").update({revoked_at:new Date().toISOString()}).eq("id",body.id).eq("user_id",user.id).is("revoked_at",null).select("id").maybeSingle();if(error)throw Error();if(!data)return reply({error:"Key not found or already revoked."},404);return reply({ok:true});}
 if(body.action!=="create"||typeof body.name!=="string"||body.name.trim().length<1||body.name.trim().length>60)return reply({error:"Enter a key name of 1–60 characters."},400);
 if(!user.email_confirmed_at)return reply({error:"Verify your account email first."},403);
 const secret="klin_sk_"+randomBytes(32).toString("hex");const hash=createHash("sha256").update(secret).digest("hex");const prefix=secret.slice(0,16);
 const {data,error:write}=await db.rpc("klin_create_api_key",{p_user:user.id,p_name:body.name.trim(),p_hash:hash,p_prefix:prefix});if(write||!data)return reply({error:/limit reached/i.test(write?.message??"")?"Key limit reached. Revoke an active key or try again tomorrow.":"Could not create API key."},/limit reached/i.test(write?.message??"")?429:503);
 return reply({id:data,key:secret,prefix},201);
 }catch{return reply({error:"API key management is unavailable."},503)}}
