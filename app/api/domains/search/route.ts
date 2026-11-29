import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasTrustedOrigin, readLimitedJson } from "@/lib/request-security";
const TLDS=["com","net","org","co","io","dev","app","ai","xyz","online","website","tech","me","site","shop","store"];
type Money={currencyCode:string;value:number};
type Availability={domain:string;available:boolean;inventory?:string;error?:unknown;prices?:Array<{term:string;period:number;price:Money;renewalPrice?:Money}>};
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return NextResponse.json({error:"Untrusted request origin."},{status:403});
 try{
  const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();
  if(error||!user)return NextResponse.json({error:"Sign in to search domains."},{status:401});
  const parsed=await readLimitedJson(request,2048);
  if(!parsed.ok)return NextResponse.json({error:parsed.error},{status:parsed.status});
  const body=parsed.value as {name?:unknown}|null;
  const input=typeof body?.name==="string"?body.name.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/$/,""):"";
  const base=input.split(".")[0].normalize("NFKD").replace(/[^a-z0-9-]/g,"").replace(/^-+|-+$/g,"").slice(0,55);
  if(base.length<2)return NextResponse.json({error:"Enter at least two letters or numbers."},{status:400});
  const candidates=/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(input)&&input.length<=253?[input]:TLDS.map(tld=>base+"."+tld);
  const token=process.env.GODADDY_PAT;
  if(!token)return NextResponse.json({error:"GoDaddy price search is not connected. Ask your administrator to enable the read-only GoDaddy connection."},{status:503});
  const response=await fetch("https://api.godaddy.com/v3/domains/check-availability",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({domains:candidates,optimizeFor:"SPEED"}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok)return NextResponse.json({error:"GoDaddy could not return pricing. Check the connection or try again later."},{status:502});
  const payload=await response.json() as {items?:Availability[]};
  const results=(payload.items??[]).filter(item=>!item.error&&candidates.includes(item.domain)).map(item=>{
   const terms=(item.prices??[]).filter(p=>p.term==="YEAR"&&p.period>0&&p.price?.currencyCode==="USD"&&Number.isFinite(p.price.value)&&p.price.value>=0).sort((a,b)=>a.price.value-b.price.value);
   const term=terms[0];
   return {domain:item.domain,available:item.available===true,years:term?.period??1,registrationPrice:term?term.price.value/100:null,renewalPrice:term?.renewalPrice?.currencyCode==="USD"&&Number.isFinite(term.renewalPrice.value)?term.renewalPrice.value/100/term.period:null,premium:item.inventory==="PREMIUM",currency:"USD"};
  }).sort((a,b)=>Number(b.available)-Number(a.available)||(a.registrationPrice??Infinity)-(b.registrationPrice??Infinity)||(a.renewalPrice??Infinity)-(b.renewalPrice??Infinity));
  return NextResponse.json({results,source:"GoDaddy",note:"GoDaddy indicative USD prices, ranked by lowest upfront total among checked domains. Taxes, fees and promotions may change at checkout. Renewal shown per year when provided. No domain is purchased by Klin."},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Unable to search GoDaddy domains right now."},{status:503});}
}
