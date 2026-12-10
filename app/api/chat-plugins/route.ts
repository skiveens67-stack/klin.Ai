import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {repositoryReadUrl,repositoryMetadata} from "@/lib/klin-github-repository-read";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {sealPluginCredential,openPluginCredential,pluginActionAllowed,type PluginScope,type PluginEnvelope} from "@/lib/klin-chat-plugin-policy";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fields="id,conversation_id,provider,revoked_at,last_test_at,created_at";
function config(){const key=process.env.KLIN_CHAT_PLUGIN_ENCRYPTION_KEY;return process.env.KLIN_PHASE_INTEGRATION_ENABLED==="true"&&process.env.VERCEL_ENV==="preview"&&key&&/^[a-f0-9]{64}$/i.test(key)?Buffer.from(key,"hex"):null;}
async function ownsChat(auth:Awaited<ReturnType<typeof createSupabaseServerClient>>,owner:string,chat:string){
 const {data,error}=await auth.from("conversations").select("id").eq("id",chat).eq("user_id",owner).maybeSingle();if(error)throw Error();return !!data;
}
export async function GET(request:Request){try{
 const auth=await createSupabaseServerClient(),{data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const chat=new URL(request.url).searchParams.get("chat");if(!uuid(chat))return reply({error:"Choose a conversation."},400);if(!await ownsChat(auth,user.id,chat))return reply({error:"Conversation not found."},404);
 if(!config())return reply({enabled:false,connections:[],note:"Chat plugin storage is not configured on this preview."});
 const {data,error:read}=await createSupabaseAdminClient().from("klin_chat_plugin_v2").select(fields).eq("owner_id",user.id).eq("conversation_id",chat).order("created_at",{ascending:false}).limit(50);
 if(read)throw Error();return reply({enabled:true,connections:data??[]});
 }catch{return reply({error:"Plugin connection service unavailable."},503);}}
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);try{
 const auth=await createSupabaseServerClient(),{data:{user},error}=await auth.auth.getUser();if(error||!user||!user.email_confirmed_at)return reply({error:"Verified account required."},401);
 const key=config();if(!key)return reply({error:"Plugin storage is not enabled."},503);
 const p=await readLimitedJson(request,8192);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b!=="object"||Array.isArray(b)||!uuid(b.chatId)||!await ownsChat(auth,user.id,b.chatId))return reply({error:"Owned conversation required."},404);
 const db=createSupabaseAdminClient();
 if(b.action==="connect"){
  if(Object.keys(b).some(k=>!["action","chatId","token"].includes(k))||typeof b.token!=="string"||b.token.length<20||b.token.length>512||! /^[A-Za-z0-9_]+$/.test(b.token))return reply({error:"Enter a valid GitHub token in this secure form."},400);
  const id=randomUUID(),scope:PluginScope={owner:user.id,chat:b.chatId,connection:id,provider:"github"};
  const envelope=sealPluginCredential(scope,b.token,key);
  const {data,error}=await db.from("klin_chat_plugin_v2").insert({id,owner_id:user.id,conversation_id:b.chatId,provider:"github",envelope}).select(fields).single();
  if(error?.code==="23505")return reply({error:"Revoke the existing connection before adding another."},409);if(error)throw Error();return reply({connection:data},201);
 }
 if(!uuid(b.id)||Object.keys(b).some(k=>!(b.action==="read-repository"?["action","chatId","id","owner","repository"]:["action","chatId","id"]).includes(k)))return reply({error:"Invalid connection request."},400);
 if(b.action==="revoke"){
  const {data,error}=await db.from("klin_chat_plugin_v2").update({revoked_at:new Date().toISOString(),envelope:null}).eq("id",b.id).eq("owner_id",user.id).eq("conversation_id",b.chatId).is("revoked_at",null).select("id").maybeSingle();
  if(error)throw Error();if(!data)return reply({error:"Active connection not found."},404);return reply({revoked:true});
 }
 if(b.action==="test"||b.action==="read-repository"){
  const readRepo=b.action==="read-repository";const url=readRepo?repositoryReadUrl(b.owner,b.repository):"https://api.github.com/user";if(!url)return reply({error:"Provide a valid repository owner and name."},400);
  const now=new Date(),cutoff=new Date(now.getTime()-30000).toISOString();
  const {data,error}=await db.from("klin_chat_plugin_v2").update({last_test_at:now.toISOString()}).eq("id",b.id).eq("owner_id",user.id).eq("conversation_id",b.chatId).is("revoked_at",null).or("last_test_at.is.null,last_test_at.lt."+cutoff).select("id,envelope").maybeSingle();
  if(error)throw Error();if(!data)return reply({error:"Connection unavailable or recently tested."},429);
  const scope:PluginScope={owner:user.id,chat:b.chatId,connection:b.id,provider:"github"};
  if(!pluginActionAllowed({scope,authenticatedOwner:user.id,activeChat:b.chatId,action:"repository:read",grantedActions:["repository:read"],revoked:false,explicitApproval:true}))return reply({error:"Connection not authorized."},403);
  const token=openPluginCredential(scope,data.envelope as PluginEnvelope,key);
  const response=await fetch(url,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","User-Agent":"Klin-Chat-Connection"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok){await response.body?.cancel();return reply({error:"GitHub did not verify this connection."},502);}
  const reader=response.body?.getReader();if(!reader)return reply({error:"Empty connection response."},502);const decoder=new TextDecoder();let bytes=0,raw="";try{while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>128*1024){await reader.cancel();return reply({error:"Connection response too large."},502);}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
  const result=JSON.parse(raw) as {login?:unknown};if(readRepo){const metadata=repositoryMetadata(result,String(b.owner),String(b.repository));if(!metadata)return reply({error:"Unexpected repository response."},502);return reply({repository:metadata,note:"Read-only metadata; no files, writes or automatic chat dispatch."});}if(typeof result.login!=="string"||! /^[a-zA-Z0-9-]{1,100}$/.test(result.login))return reply({error:"Unexpected connection response."},502);
  return reply({verified:true,account:result.login,note:"Read-only connection test. Chat tool execution is not enabled."});
 }
 return reply({error:"Unsupported action."},400);
 }catch{return reply({error:"Plugin operation unavailable."},503);}}
