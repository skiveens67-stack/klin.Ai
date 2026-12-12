import {createSupabaseServerClient} from "@/lib/supabase/server";
import {validVoice} from "@/lib/chat-preferences";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";

const reply=(body:unknown,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted request origin."},403);
 const input=await readLimitedJson(request,512);
 if(!input.ok)return reply({error:input.error},input.status);
 const data=input.value as {voice?:unknown;accountId?:unknown}|null;
 if(!data||typeof data!=="object"||Object.keys(data).length!==2||!validVoice(data.voice)||typeof data.accountId!=="string")return reply({error:"Choose an available voice."},400);
 try{
  const client=await createSupabaseServerClient();
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user)return reply({error:"Sign in to save your voice."},401);
  if(user.id!==data.accountId)return reply({error:"Your account session changed. Refresh and try again."},403);
  const result=await client.auth.updateUser({data:{klin_voice:data.voice}});
  if(result.error)return reply({error:"Unable to save your voice preference."},503);
  return reply({voice:data.voice},200);
 }catch{return reply({error:"Unable to save your voice preference."},503)}
}
