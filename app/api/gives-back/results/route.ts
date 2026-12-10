import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {easternDate,publishedCharityResults} from "@/lib/klin-charity-results";
export const dynamic="force-dynamic";
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request){try{
 const auth=await createSupabaseServerClient(),{data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const today=easternDate(new Date()),current=Number(today.slice(0,4)),param=new URL(request.url).searchParams.get("year"),year=param===null?current:Number(param);
 if(!Number.isInteger(year)||year<2026||year>current)return reply({error:"Invalid election year."},400);
 if(process.env.KLIN_PHASE_INTEGRATION_ENABLED!=="true"||process.env.VERCEL_ENV!=="preview")return reply({enabled:false,year,christmas:null,winners:null});
 const db=createSupabaseAdminClient();
 const [christmas,final]=await Promise.all([
 today>=year+"-12-25"?db.rpc("klin_charity_rankings_v2",{p_year:year,p_cutoff:year+"-12-24"}):Promise.resolve({data:[],error:null}),
 today>year+"-12-31"?db.rpc("klin_charity_rankings_v2",{p_year:year,p_cutoff:year+"-12-31"}):Promise.resolve({data:[],error:null})]);
 if(christmas.error||final.error)throw Error();
 return reply({enabled:true,...publishedCharityResults(year,today,christmas.data??[],final.data??[]),paymentEnabled:false});
 }catch{return reply({error:"Charity results unavailable."},503);}}
