import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {identityEligibility,identityPublicStatus,type IdentityAttestation} from "@/lib/klin-identity-policy";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.KLIN_PHASE_INTEGRATION_ENABLED==="true"&&process.env.VERCEL_ENV==="preview";
const day=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
async function authUser(){const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();return error?null:user;}
async function attestation(db:ReturnType<typeof createSupabaseAdminClient>,user:string):Promise<IdentityAttestation|null>{
 const {data,error}=await db.from("klin_identity_attestations_v2").select("user_id,provider_session_id,person_key,status,adult,business_verified,verified_at,expires_at").eq("user_id",user).maybeSingle();if(error)throw Error();if(!data)return null;return {userId:data.user_id,providerSessionId:data.provider_session_id,uniquePersonKey:data.person_key,status:data.status,ageOver18:data.adult,businessVerified:data.business_verified,verifiedAt:Date.parse(data.verified_at),expiresAt:Date.parse(data.expires_at)};
}
export async function GET(){try{const user=await authUser();if(!user)return reply({error:"Sign in required."},401);if(!enabled())return reply({enabled:false,identity:{status:"unverified"},candidates:[],open:false,note:"Verified voting is not enabled."});
 const db=createSupabaseAdminClient(),today=day(),year=Number(today.slice(0,4));
 const [a,r]=await Promise.all([attestation(db,user.id),db.rpc("klin_charity_rankings_v2",{p_year:year,p_cutoff:today})]);if(r.error)throw Error();
 const rows=(r.data??[]) as {charity_id:string;name:string;category:string;draw_order:number;votes:number}[];const ready=rows.length===30&&["homeless","animal","children"].every(c=>rows.filter(x=>x.category===c).length===10);
 return reply({enabled:true,identity:identityPublicStatus(a,user.id),eligible:identityEligibility(a,user.id,"vote:person").allowed,candidates:ready?rows:[],open:ready&&today>=year+"-12-22"&&today<=year+"-12-31",note:ready?"One vote per verified person per day.":"Verified charity slate not ready."});
 }catch{return reply({error:"Voting storage unavailable."},503);}}
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);try{const user=await authUser();if(!user)return reply({error:"Sign in required."},401);if(!enabled())return reply({error:"Voting is not enabled."},503);
 const p=await readLimitedJson(request,1024);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>k!=="charityId")||typeof b.charityId!=="string"||! /^[a-zA-Z0-9_-]{1,128}$/.test(b.charityId))return reply({error:"Choose a charity."},400);
 const db=createSupabaseAdminClient(),a=await attestation(db,user.id);if(!identityEligibility(a,user.id,"vote:person").allowed)return reply({error:"Verified person identity is required."},403);
 const {data,error}=await db.rpc("klin_cast_charity_vote_v2",{p_user:user.id,p_charity:b.charityId});if(error)throw Error();if(data!==true)return reply({error:"Vote unavailable: voting may be closed, the charity slate incomplete, or you already voted today."},409);return reply({accepted:true},201);
 }catch{return reply({error:"Vote could not be recorded."},503);}}
