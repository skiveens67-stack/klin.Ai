import {acceptedPreviewTerms} from "@/lib/klin-preview-acceptance";
import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
function safeDestination(value:unknown):string|null{
 if(typeof value!=="string"||value.length>500)return null;
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||!u.hostname.includes(".")||/^(?:\d+\.)|\.(?:localhost|local|internal)$/i.test(u.hostname))return null;return u.href.length<=500?u.href:null}catch{return null}
}
export async function GET(request:Request){
 try{
  const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);
  const db=createSupabaseAdminClient();
  if(new URL(request.url).searchParams.get("mine")==="1"){
   const {data,error}=await db.from("klin_promotion_campaigns").select("id,headline,message,destination,company_name,duration_seconds,image_urls,video_url,price_cents,review_state,payment_state,created_at").eq("owner_user_id",user.id).order("created_at",{ascending:false}).limit(30);
   if(error)throw Error();return reply({campaigns:data??[],checkoutEnabled:false});
  }
  const now=new Date().toISOString();
  const {data,error}=await db.from("klin_promotion_campaigns").select("id,headline,message,destination,company_name,duration_seconds,image_urls,video_url").eq("review_state","approved").eq("payment_state","paid").lte("starts_at",now).gt("ends_at",now).order("created_at",{ascending:false}).limit(20);
  if(error)throw Error();const valid=(data??[]).filter((x:{destination:string})=>safeDestination(x.destination));return reply({sponsor:valid.length?valid[Math.floor(Math.random()*valid.length)]:null});
 }catch{return reply({error:"Promotion service unavailable."},503)}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted request origin."},403);
 try{
  const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user||!user.email_confirmed_at)return reply({error:"Sign in and verify your email first."},403);
 if(!await acceptedPreviewTerms(user.id))return reply({error:"Accept the current Klin preview terms first."},403);
  const parsed=await readLimitedJson(request,8192);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
  const b=parsed.value as Record<string,unknown>|null;if(!b||typeof b.headline!=="string"||typeof b.message!=="string")return reply({error:"Enter a headline and description."},400);
  const headline=b.headline.trim(),message=b.message.trim(),destination=safeDestination(b.destination);
  const duration=b.duration_seconds===undefined?15:Number(b.duration_seconds),company=typeof b.company_name==="string"?b.company_name.trim():headline;
  const images=Array.isArray(b.image_urls)?b.image_urls:[],video=b.video_url?safeDestination(b.video_url):null;
  if(!Number.isInteger(duration)||duration<15||duration>180||duration%15||!company||company.length>70||images.length>4||images.some(v=>!safeDestination(v))||(b.video_url&&!video))return reply({error:"Choose 15–180 seconds in 15-second increments, company name, and up to four HTTPS image links plus one optional HTTPS video link."},400);
  if(!headline||headline.length>70||!message||message.length>140||!destination)return reply({error:"Enter a headline of up to 70 characters, a description of up to 140 characters, and a public HTTPS link."},400);
  const db=createSupabaseAdminClient();
  const {count,error:countError}=await db.from("klin_promotion_campaigns").select("id",{head:true,count:"exact"}).eq("owner_user_id",user.id).gte("created_at",new Date(Date.now()-86400000).toISOString());if(countError)throw Error();
  if((count??0)>=10)return reply({error:"Daily campaign draft limit reached."},429);
  const {data,error}=await db.from("klin_promotion_campaigns").insert({owner_user_id:user.id,headline,message,destination,company_name:company,duration_seconds:duration,image_urls:images.map(safeDestination),video_url:video,price_cents:duration/15*500,currency:"usd",review_state:"draft",payment_state:"unpaid"}).select("id,headline,message,destination,company_name,duration_seconds,image_urls,video_url,price_cents,review_state,payment_state,created_at").single();
  if(error)throw Error();return reply({campaign:data,checkoutEnabled:false,note:"Draft saved. No charge or placement has started."},201);
 }catch{return reply({error:"Could not save campaign. No payment was taken."},503)}
}
