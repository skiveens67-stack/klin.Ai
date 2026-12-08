// Preview of user-controlled persistent memory. Disabled pending isolated database tests.
import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.VERCEL_ENV==="preview"&&process.env.KLIN_BRAIN_MEMORY_PREVIEW_ENABLED==="true";
export async function GET(){
 if(!enabled())return reply({error:"Memory preview not enabled."},503);
 try{
 const db=await createSupabaseServerClient();const {data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user||!user.email_confirmed_at)return reply({error:"Verified account required."},401);
 const {data,error}=await db.from("klin_brain_memories").select("slot,question,answer,created_at").eq("user_id",user.id).order("slot").limit(100);
 if(error)return reply({error:"Memory unavailable."},503);
 return reply({memories:data??[],limit:100});
 }catch{return reply({error:"Memory unavailable."},503);}
}
export async function POST(request:Request){
 if(!enabled())return reply({error:"Memory preview not enabled."},503);
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{
 const db=await createSupabaseServerClient();const {data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user||!user.email_confirmed_at)return reply({error:"Verified account required."},401);
 const parsed=await readLimitedJson(request,8192);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 if(!parsed.value||typeof parsed.value!=="object"||Array.isArray(parsed.value))return reply({error:"Invalid request."},400);
 const b=parsed.value as Record<string,unknown>;
 if(Object.keys(b).some(k=>!["action","slot","question","answer","confirmed"].includes(k))||b.confirmed!==true||typeof b.slot!=="number"||!Number.isInteger(b.slot)||b.slot<1||b.slot>100)return reply({error:"Explicit confirmation and a valid memory slot required."},400);
 const slot=b.slot;
 if(b.action==="delete"){
 const {data,error}=await db.from("klin_brain_memories").delete().eq("user_id",user.id).eq("slot",slot).select("slot").maybeSingle();
 if(error)return reply({error:"Unable to remove memory."},503);
 return data?reply({deleted:true,slot}):reply({error:"Memory not found."},404);
 }
 if(!["save","update"].includes(String(b.action))||typeof b.question!=="string"||typeof b.answer!=="string"||b.question.length>300||b.answer.length>1000||!b.question.trim()||!b.answer.trim())return reply({error:"Valid question and answer required."},400);
 const values={question:b.question.trim(),answer:b.answer.trim()};
 const query=b.action==="save"?db.from("klin_brain_memories").insert({user_id:user.id,slot,...values}):db.from("klin_brain_memories").update(values).eq("user_id",user.id).eq("slot",slot);
 const {data,error}=await query.select("slot,question,answer,created_at").maybeSingle();
 if(error)return reply({error:error.code==="23505"?"Memory slot already occupied. Choose another slot or explicitly update.":"Unable to save memory."},error.code==="23505"?409:503);
 return data?reply({memory:data}):reply({error:"Memory not found."},404);
 }catch{return reply({error:"Memory unavailable."},503);}
}
