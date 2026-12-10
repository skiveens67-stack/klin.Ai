import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {donationQuote} from "@/lib/klin-gives-back";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{
  const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();
  if(error||!user)return reply({error:"Sign in required."},401);
  const p=await readLimitedJson(request,1024);if(!p.ok)return reply({error:p.error},p.status);
  const b=p.value as Record<string,unknown>|null;
  if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>k!=="amountCents")||typeof b.amountCents!=="number"||!Number.isSafeInteger(b.amountCents)||b.amountCents<1||b.amountCents>100000000)return reply({error:"Enter a donation between $0.01 and $1,000,000."},400);
  return reply({quote:donationQuote(b.amountCents),currency:"USD",paymentEnabled:false,note:"Estimate only. No money is collected. Charity verification and payment approval are pending."});
 }catch{return reply({error:"Donation estimate unavailable."},503);}
}
