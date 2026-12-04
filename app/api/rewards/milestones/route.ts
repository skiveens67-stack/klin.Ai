import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);const {data,error}=await createSupabaseAdminClient().rpc("klin_milestone_status",{p_user:user.id});if(error)throw Error();return reply(data)}catch{return reply({error:"Milestones unavailable."},503)}}
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);try{
 const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user||!user.email_confirmed_at)return reply({error:"Verify your email first."},403);
 const p=await readLimitedJson(request,2048);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as {action?:string;month?:number;day?:number;id?:string}|null;const db=createSupabaseAdminClient();
 if(b?.action==="birthday"){
 const m=Number(b.month),d=Number(b.day);if(!Number.isInteger(m)||m<1||m>12||!Number.isInteger(d)||d<1||d>new Date(Date.UTC(2000,m,0)).getUTCDate())return reply({error:"Choose a valid birthday."},400);
 const {error}=await db.from("klin_reward_birthdays").insert({user_id:user.id,month:m,day:d});if(error)return reply({error:error.code==="23505"?"Birthday already saved. Contact support for corrections.":"Could not save birthday."},error.code==="23505"?409:503);return reply({saved:true});
 }
 if(b?.action==="claim"&&typeof b.id==="string"&&["birthday","first_sale","first_year","fifth_year","sale_500"].includes(b.id)){
 const {data,error}=await db.rpc("klin_claim_milestone",{p_user:user.id,p_reward:b.id});if(error)throw Error();if(data===-1)return reply({error:"This milestone is not eligible yet."},409);return reply({awarded:data});
 }return reply({error:"Invalid reward request."},400);
 }catch{return reply({error:"Could not update milestone."},503)}}
