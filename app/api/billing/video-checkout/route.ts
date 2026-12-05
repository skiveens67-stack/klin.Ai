import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {getStripeClient} from "@/lib/stripe";
import {getKlinAppOrigin} from "@/lib/app-url";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {acceptedPreviewTerms} from "@/lib/klin-preview-acceptance";
import {VIDEO_GEM_PACKS,videoCheckoutEnabled,videoPack} from "@/lib/video-checkout";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);if(!videoCheckoutEnabled())return reply({enabled:false,packs:[]});
 const stripe=getStripeClient();const packs=await Promise.all(Object.keys(VIDEO_GEM_PACKS).map(async code=>{const pack=videoPack(code);if(!pack)return null;const p=await stripe.prices.retrieve(pack.price);return p.active&&p.livemode&&p.type==="one_time"&&p.currency==="usd"&&Number.isSafeInteger(p.unit_amount)&&p.unit_amount!>=50?{code,gems:pack.gems,cents:p.unit_amount}:null;}));
 return reply({enabled:true,packs:packs.filter(Boolean)});
 }catch{return reply({enabled:false,packs:[],error:"Checkout unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 if(!videoCheckoutEnabled())return reply({error:"Video checkout is not open yet."},503);
 try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user?.email||!user.email_confirmed_at)return reply({error:"Verify your email before checkout."},403);
 if(!await acceptedPreviewTerms(user.id))return reply({error:"Accept the current preview terms."},403);
 const parsed=await readLimitedJson(request,4096);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const b=parsed.value as Record<string,unknown>|null;const pack=videoPack(b?.pack_code);const idem=request.headers.get("idempotency-key");
 if(!pack||!idem||! /^[a-zA-Z0-9-]{8,100}$/.test(idem))return reply({error:"Choose an available Gems pack."},400);
 const stripe=getStripeClient(),p=await stripe.prices.retrieve(pack.price);
 if(!p.active||!p.livemode||p.type!=="one_time"||p.currency!=="usd"||!Number.isSafeInteger(p.unit_amount)||p.unit_amount!<50||b?.expected_cents!==p.unit_amount)return reply({error:"Price changed or unavailable. Reload the pack list."},409);
 const origin=getKlinAppOrigin(),metadata={purchase_type:"video_gems",user_id:user.id,pack_code:pack.code,gems_amount:String(pack.gems),price_id:pack.price,expected_cents:String(p.unit_amount)};
 const session=await stripe.checkout.sessions.create({mode:"payment",customer_email:user.email,client_reference_id:user.id,line_items:[{price:pack.price,quantity:1}],metadata,payment_intent_data:{metadata},success_url:origin+"/wallet/success?session_id={CHECKOUT_SESSION_ID}",cancel_url:origin+"/wallet/cancel"},{idempotencyKey:"klin-video-gems-"+user.id+"-"+pack.code+"-"+idem});
 if(!session.url)return reply({error:"Checkout URL unavailable."},502);
 return reply({checkout_url:session.url});
 }catch{return reply({error:"Unable to open secure video checkout."},502);}
}
