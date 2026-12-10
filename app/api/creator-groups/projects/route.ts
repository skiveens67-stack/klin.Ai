import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {parseProjectDraftUpdate} from "@/lib/project-draft-updates";
export const dynamic="force-dynamic";
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.KLIN_PHASE_INTEGRATION_ENABLED==="true"&&process.env.VERCEL_ENV==="preview";
const group=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function user(){const auth=await createSupabaseServerClient();const {data,error}=await auth.auth.getUser();return error?null:data.user;}
export async function GET(request:Request){try{
 const u=await user();if(!u)return reply({error:"Sign in required."},401);if(!enabled())return reply({error:"Group collaboration is not enabled."},503);
 const g=new URL(request.url).searchParams.get("group");if(!group(g))return reply({error:"Choose a group."},400);
 const {data,error}=await createSupabaseAdminClient().rpc("klin_group_list_projects_v2",{p_user:u.id,p_group:g});if(error)throw Error();return reply({projects:data??[]});
 }catch{return reply({error:"Shared projects unavailable."},503);}}
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);try{
 const u=await user();if(!u||!u.email_confirmed_at)return reply({error:"Verified account required."},401);if(!enabled())return reply({error:"Group collaboration is not enabled."},503);
 const p=await readLimitedJson(request,12288);if(!p.ok)return reply({error:p.error},p.status);
 const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b)||!group(b.groupId)||!uuid(b.projectId))return reply({error:"Choose a group and project."},400);
 const db=createSupabaseAdminClient();let response;
 if(b.action==="link"||b.action==="unlink"){
  if(Object.keys(b).some(k=>!["action","groupId","projectId"].includes(k)))return reply({error:"Unexpected fields."},400);
  response=await db.rpc(b.action==="link"?"klin_group_link_project_v2":"klin_group_unlink_project_v2",{p_user:u.id,p_group:b.groupId,p_project:b.projectId});
 }else if(b.action==="edit"){
  if(Object.keys(b).some(k=>!["action","groupId","projectId","expectedUpdatedAt","title","description"].includes(k))||typeof b.expectedUpdatedAt!=="string"||b.expectedUpdatedAt.length>40||!Number.isFinite(Date.parse(b.expectedUpdatedAt)))return reply({error:"Invalid edit."},400);
  const draft=parseProjectDraftUpdate({...("title" in b?{title:b.title}:{}),...("description" in b?{description:b.description}:{})});if(!draft.ok)return reply({error:draft.error},400);
  response=await db.rpc("klin_group_edit_project_v2",{p_user:u.id,p_group:b.groupId,p_project:b.projectId,p_title:draft.value.title??null,p_description:draft.value.description??null,p_expected:b.expectedUpdatedAt});
 }else return reply({error:"Invalid action."},400);
 if(response.error)throw Error();if(response.data!==true)return reply({error:"Operation not permitted or the draft has changed. Refresh and check your role."},409);return reply({saved:true});
 }catch{return reply({error:"Group project operation unavailable."},503);}}
