import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin,readLimitedJson } from "@/lib/request-security";
export const dynamic="force-dynamic";
const fields="business_name,country,business_type,business_status,identity_status";
const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const configured=()=>process.env.KLIN_IDENTITY_ENABLED==="true"&&Boolean(process.env.STRIPE_IDENTITY_SECRET_KEY?.match(/^(sk|rk)_live_/));
type Session={id:string;status:string;livemode:boolean;client_reference_id:string|null;type:string;url?:string|null;options?:{document?:{require_matching_selfie?:boolean}};verified_outputs?:{dob?:{day:number;month:number;year:number}};redaction?:unknown};
async function stripe(path:string,body?:URLSearchParams,key?:string):Promise<Session>{
 const headers:Record<string,string>={Authorization:"Bearer "+process.env.STRIPE_IDENTITY_SECRET_KEY};
 if(body)headers["Content-Type"]="application/x-www-form-urlencoded";
 if(key)headers["Idempotency-Key"]=key;
 const r=await fetch("https://api.stripe.com/v1/identity/verification_sessions"+path,{method:body?"POST":"GET",headers,body,cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new Error("Verification provider unavailable.");
 return await r.json() as Session;
}
function adult(d:Session["verified_outputs"]):boolean|null{
 const dob=d?.dob;if(!dob||![dob.day,dob.month,dob.year].every(Number.isInteger))return null;
 const born=new Date(Date.UTC(dob.year,dob.month-1,dob.day)),today=new Date();
 if(born.getUTCFullYear()!==dob.year||born.getUTCMonth()!==dob.month-1||born.getUTCDate()!==dob.day||dob.year<1900||born>today)return null;
 let age=today.getUTCFullYear()-dob.year;if(today.getUTCMonth()+1<dob.month||(today.getUTCMonth()+1===dob.month&&today.getUTCDate()<dob.day))age--;
 return age>=18;
}
export async function GET(){
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();const {data,error:readError}=await db.from("klin_seller_profiles").select(fields).eq("user_id",user.id).maybeSingle();if(readError)throw readError;
 return reply({profile:data,identityAvailable:configured(),eligible:data?.business_status==="verified"&&data?.identity_status==="verified_adult"});
 }catch{return reply({error:"Seller setup is unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted request origin."},403);
 try{
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const parsed=await readLimitedJson(request,4096);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const b=parsed.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b))return reply({error:"Invalid request."},400);
 const db=createSupabaseAdminClient();
 if(b.action==="business"){
 const name=typeof b.business_name==="string"?b.business_name.trim():"";
 const country=typeof b.country==="string"?b.country.trim().toUpperCase():"";
 const type=typeof b.business_type==="string"?b.business_type:"";
 if(name.length<2||name.length>160||!/^[A-Z]{2}$/.test(country)||!["sole_proprietor","llc","corporation","partnership","other"].includes(type)||b.authorized!==true)return reply({error:"Enter your real business details and confirm you are authorized to represent it."},400);
 const {error:write}=await db.from("klin_seller_profiles").insert({user_id:user.id,business_name:name,country,business_type:type});
 if(write)return reply({error:write.code==="23505"?"A business profile already exists. Contact support to update it.":"Could not create business profile."},409);
 return reply({message:"Business profile saved for review. This does not form or legally register a business."},201);
 }
 const {data:p,error:read}=await db.from("klin_seller_profiles").select("identity_session_id,identity_status").eq("user_id",user.id).maybeSingle();
 if(read||!p)return reply({error:"Create your business profile first."},403);
 if(!configured())return reply({error:"ID and selfie verification is not enabled yet. Selling stays locked."},503);
 if(b.action==="verify"){
 if(b.consent!==true)return reply({error:"Consent to the verification provider is required."},400);
 if(p.identity_status==="verified_adult")return reply({message:"Age verification completed."});
 if(p.identity_status==="ineligible")return reply({error:"Seller age requirement not met. Contact support if you believe this is incorrect."},403);
 let s:Session;
 if(p.identity_session_id){s=await stripe("/"+encodeURIComponent(p.identity_session_id));}
 else{
 const form=new URLSearchParams({type:"document",client_reference_id:user.id,"options[document][require_matching_selfie]":"true",return_url:new URL("/marketplace",request.url).toString()});
 s=await stripe("",form,"klin-seller-identity-"+user.id);
 if(!s.livemode||s.client_reference_id!==user.id||s.type!=="document"||s.options?.document?.require_matching_selfie!==true)return reply({error:"Verification configuration is invalid."},503);
 const {error:write}=await db.from("klin_seller_profiles").update({identity_session_id:s.id,identity_status:"pending"}).eq("user_id",user.id).is("identity_session_id",null);
 if(write)throw write;
 }
 if(!s.livemode||s.client_reference_id!==user.id||s.type!=="document"||s.options?.document?.require_matching_selfie!==true)return reply({error:"Verification configuration is invalid."},503);
 if(s.status==="requires_input"&&s.url)return reply({url:s.url});
 return reply({message:"Check your verification status after completing the hosted verification."});
 }
 if(b.action==="refresh"){
 if(!p.identity_session_id)return reply({error:"Start verification first."},400);
 const s=await stripe("/"+encodeURIComponent(p.identity_session_id)+"?expand[]=verified_outputs");
 if(s.id!==p.identity_session_id||!s.livemode||s.client_reference_id!==user.id||s.type!=="document"||s.options?.document?.require_matching_selfie!==true||s.redaction)return reply({error:"Verification cannot be confirmed."},403);
 const eligible=s.status==="verified"?adult(s.verified_outputs):null;
 const status=eligible===true?"verified_adult":eligible===false?"ineligible":s.status==="canceled"?"failed":"pending";
 const {error:write}=await db.from("klin_seller_profiles").update({identity_status:status,identity_verified_at:eligible===true?new Date().toISOString():null}).eq("user_id",user.id).eq("identity_session_id",s.id);
 if(write)throw write;
 return reply({message:status==="verified_adult"?"Age and identity check passed. Business approval is still required.":status==="ineligible"?"The verified date of birth does not meet the seller age requirement.":"Verification is incomplete or requires review."});
 }
 return reply({error:"Unknown action."},400);
 }catch{return reply({error:"Seller setup request failed. Contact support if the problem continues."},503);}
}
