import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {parsePersonalConfig} from "@/lib/klin-personal-policy";
import {randomUUID} from "node:crypto";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.KLIN_SHARED_CONTROL_ENABLED==="true"&&process.env.VERCEL_ENV==="preview";
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
async function owner(){const a=await createSupabaseServerClient();const {data,error}=await a.auth.getUser();return error||!data.user?.email_confirmed_at?null:data.user.id}
export async function GET(){try{const u=await owner();if(!u)return reply({error:"Verified account required."},401);if(!enabled())return reply({enabled:false,assistants:[],tasks:[],executionEnabled:false});const db=createSupabaseAdminClient();const [a,t]=await Promise.all([db.from("klin_personal_drafts_v3").select("id,config,revision,updated_at").eq("owner_id",u).order("updated_at",{ascending:false}).limit(50),db.from("klin_task_controls_v3").select("id,description,duration_seconds,state,started_at,deadline,revision,checkpoint_hash,created_at").eq("owner_id",u).order("created_at",{ascending:false}).limit(50)]);if(a.error||t.error)throw Error();return reply({enabled:true,assistants:a.data??[],tasks:t.data??[],executionEnabled:false});}catch{return reply({error:"Controls unavailable."},503)}}
export async function POST(req:Request){if(!hasTrustedOrigin(req))return reply({error:"Untrusted origin."},403);try{const u=await owner();if(!u)return reply({error:"Verified account required."},401);if(!enabled())return reply({error:"Shared controls are not enabled."},503);
 const p=await readLimitedJson(req,16384);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b))return reply({error:"Invalid request."},400);
 const db=createSupabaseAdminClient(),only=(keys:string[])=>Object.keys(b).every(k=>keys.includes(k));
 if(b.action==="save-assistant"&&only(["action","config","id","revision"])){
 let config;try{config=parsePersonalConfig(b.config)}catch{return reply({error:"Invalid assistant settings."},400)}
 if(b.id===undefined&&b.revision===undefined){const {data,error}=await db.rpc("klin_personal_draft_v3",{p_owner:u,p_id:randomUUID(),p_config:config}).select("id,config,revision,updated_at").maybeSingle();if(error)throw Error();return data?reply({assistant:data},201):reply({error:"Preview assistant limit reached."},429)}
 if(!uuid(b.id)||!Number.isSafeInteger(b.revision)||Number(b.revision)<1)return reply({error:"Invalid revision."},400);
 const {data,error}=await db.from("klin_personal_drafts_v3").update({config,revision:Number(b.revision)+1,updated_at:new Date().toISOString()}).eq("id",b.id).eq("owner_id",u).eq("revision",b.revision).select("id,config,revision,updated_at").maybeSingle();if(error)throw Error();return data?reply({assistant:data}):reply({error:"Draft changed or not found."},409)
 }
 if(b.action==="delete-assistant"&&only(["action","id","revision"])&&uuid(b.id)&&Number.isSafeInteger(b.revision)){const {data,error}=await db.from("klin_personal_drafts_v3").delete().eq("id",b.id).eq("owner_id",u).eq("revision",b.revision).select("id").maybeSingle();if(error)throw Error();return data?reply({deleted:true}):reply({error:"Draft changed or not found."},409)}
 if(b.action==="draft-task"&&only(["action","description","durationSeconds","id"])&&uuid(b.id)&&typeof b.description==="string"&&b.description.trim().length>0&&b.description.length<=2000&&Number.isInteger(b.durationSeconds)&&Number(b.durationSeconds)>=60&&Number(b.durationSeconds)<=259200){
 const {data,error}=await db.rpc("klin_task_draft_v3",{p_owner:u,p_id:b.id,p_description:b.description.trim(),p_duration:b.durationSeconds}).select("id,state,revision,duration_seconds").maybeSingle();if(error)throw Error();return data?reply({task:data,executionEnabled:false},201):reply({error:"Task already exists or preview task limit reached."},409)
 }
 if(b.action==="approve-time"&&only(["action","id","revision","approvalId","additionalSeconds","explicitApproval"])&&uuid(b.id)&&uuid(b.approvalId)&&Number.isSafeInteger(b.revision)&&b.explicitApproval===true&&Number.isInteger(b.additionalSeconds)&&Number(b.additionalSeconds)>=60&&Number(b.additionalSeconds)<=259200){const {data,error}=await db.rpc("klin_task_approve_time_v3",{p_owner:u,p_id:b.id,p_revision:b.revision,p_approval:b.approvalId,p_seconds:b.additionalSeconds});if(error)throw Error();return data===true?reply({approved:true,executionEnabled:false,chargesAuthorized:false}):reply({error:"Time approval unavailable or task changed."},409)}
 if(typeof b.action==="string"&&["pause","resume","cancel"].includes(b.action)&&only(["action","id","revision"])&&uuid(b.id)&&Number.isSafeInteger(b.revision)){const {data,error}=await db.rpc("klin_task_control_v3",{p_owner:u,p_id:b.id,p_revision:b.revision,p_action:b.action});if(error)throw Error();return data===true?reply({saved:true}):reply({error:"Task changed or action unavailable."},409)}
 return reply({error:"Invalid action."},400);
 }catch{return reply({error:"Controls unavailable."},503)}}
