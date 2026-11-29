import {NextResponse} from "next/server";
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {validFileId} from "@/lib/chat-files";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
const email=(s:unknown):s is string=>typeof s==="string"&&s.length<=254&&/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(s);
function key(){const k=process.env.KLIN_PLUGIN_ENCRYPTION_KEY;if(!k||!/^[a-f0-9]{64}$/i.test(k))return null;return Buffer.from(k,"hex")}
function encrypt(value:string,k:Buffer,userId:string){const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",k,iv);c.setAAD(Buffer.from(userId+":resend"));const ciphertext=Buffer.concat([c.update(value,"utf8"),c.final()]);return [iv,c.getAuthTag(),ciphertext].map(b=>b.toString("base64")).join(".")}
function decrypt(value:string,k:Buffer,userId:string){const [iv,tag,ciphertext]=value.split(".").map(s=>Buffer.from(s,"base64"));const d=createDecipheriv("aes-256-gcm",k,iv);d.setAAD(Buffer.from(userId+":resend"));d.setAuthTag(tag);return Buffer.concat([d.update(ciphertext),d.final()]).toString("utf8")}
export async function GET(){try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);const {data,error}=await createSupabaseAdminClient().from("klin_plugin_connections").select("sender").eq("user_id",user.id).eq("provider","resend").maybeSingle();if(error)throw Error();return reply({available:!!key(),connected:!!data,sender:data?.sender??null});}catch{return reply({error:"Plugin service unavailable."},503)}}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);const p=await readLimitedJson(request,16000);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object")return reply({error:"Invalid request."},400);const db=createSupabaseAdminClient();
 if(b.action==="disconnect"){const {error}=await db.from("klin_plugin_connections").delete().eq("user_id",user.id).eq("provider","resend");if(error)throw Error();return reply({ok:true});}
 const k=key();if(!k)return reply({error:"The administrator has not enabled encrypted plugin storage."},503);
 if(b.action==="connect"){if(!user.email_confirmed_at)return reply({error:"Verify your Klin email first."},403);if(!email(b.sender)||typeof b.api_key!=="string"||!/^re_[a-zA-Z0-9_-]{10,200}$/.test(b.api_key))return reply({error:"Enter a verified sender email and your own Resend sending key."},400);const {error}=await db.from("klin_plugin_connections").upsert({user_id:user.id,provider:"resend",sender:b.sender,encrypted_key:encrypt(b.api_key,k,user.id)});if(error)throw Error();return reply({ok:true,verified:false});}
 if(b.action!=="send"||b.confirmed!==true||!validFileId(b.id)||!email(b.to)||typeof b.subject!=="string"||!b.subject.trim()||b.subject.length>200||/[\r\n]/.test(b.subject)||typeof b.text!=="string"||!b.text.trim()||b.text.length>5000)return reply({error:"Review and confirm one recipient, subject and message."},400);
 const {data:connection,error:readError}=await db.from("klin_plugin_connections").select("sender,encrypted_key").eq("user_id",user.id).eq("provider","resend").maybeSingle();if(readError||!connection)return reply({error:"Connect your own Resend account first."},409);
 if(b.from!==connection.sender)return reply({error:"The connected sender changed. Review your message again."},409);
 const {data:reserved,error:reserveError}=await db.rpc("klin_reserve_plugin_send",{p_user:user.id,p_id:b.id});if(reserveError||!reserved)return reply({error:"Duplicate request or daily sending limit reached."},429);
 let status="unknown";try{const upstream=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+decrypt(connection.encrypted_key,k,user.id),"Content-Type":"application/json","Idempotency-Key":"klin/"+user.id+"/"+b.id},body:JSON.stringify({from:connection.sender,to:[b.to],subject:b.subject,text:b.text}),signal:AbortSignal.timeout(15000)});if(upstream.ok){status="accepted";return reply({ok:true,status:"accepted"});}status=upstream.status>=500?"unknown":"failed";return reply({error:status==="unknown"?"Delivery status unknown. Check Resend before sending again.":"Resend rejected the send. Check your sending key, domain and quota."},502);}catch{return reply({error:"Delivery status unknown. Check Resend before trying again."},502);}finally{await db.from("klin_plugin_sends").update({status}).eq("user_id",user.id).eq("id",b.id);}
 }catch{return reply({error:"Plugin service unavailable."},503)}
}
