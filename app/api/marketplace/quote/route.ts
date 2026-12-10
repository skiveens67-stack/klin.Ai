import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {exchangeQuote} from "@/lib/klin-exchange-settlement";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{
  const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();
  if(error||!user)return reply({error:"Sign in required."},401);
  const p=await readLimitedJson(request,1024);if(!p.ok)return reply({error:p.error},p.status);
  const b=p.value as Record<string,unknown>|null;
  if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>k!=="amountCents")||typeof b.amountCents!=="number"||!Number.isSafeInteger(b.amountCents)||b.amountCents<1||b.amountCents>10000000000)return reply({error:"Enter a positive sale amount up to $100 million."},400);
  return reply({quote:exchangeQuote(b.amountCents),settlementEnabled:false,note:"Estimate before processor fees and taxes. No sale, escrow or payout is initiated."});
 }catch{return reply({error:"Sale estimate unavailable."},503);}
}
