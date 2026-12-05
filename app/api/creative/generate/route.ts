import {cloudflareImageConfig,canFallbackImage,generateCloudflareImage} from "@/lib/cloudflare-image";
import {isPreviewOwner} from "@/lib/klin-preview-owner";
import {acceptedPreviewTerms} from "@/lib/klin-preview-acceptance";
import {refreshPlanGems} from "@/lib/klin-plan-gems";
import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {KLIN_V7_SAFETY_POLICY} from "@/lib/klin-v7-safety";
export const dynamic="force-dynamic";
export const maxDuration=300;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const bucket="klin-generated-media";
const path=(user:string,id:string)=>user+"/"+id;
const shared=()=>process.env.KLIN_SHARED_MEDIA_ENABLED==="true"&&!!process.env.GEMINI_API_KEY;

// Temporary preview-only test route. Authorization uses the verified auth user ID,
// never a browser-provided email or editable profile attribute.
const testImageAccount=isPreviewOwner;
// Preview owner retains the existing bounded allowance; fallback is opt-in and uses the same reservation.

export async function GET(request:Request){try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);const db=createSupabaseAdminClient();const id=new URL(request.url).searchParams.get("id");if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({error:"Invalid media id."},400);let query=db.from("klin_media_generations").select("id,kind,state,cost,mime,created_at").eq("user_id",user.id);if(id)query=query.eq("id",id);const {data,error}=await query.order("created_at",{ascending:false}).limit(id?1:30);if(error)throw Error();const {data:subs,error:se}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(se)throw Error();const paid=(subs??[]).some(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>Date.now()));const jobs=await Promise.all((data??[]).map(async j=>{if(j.state!=="ready")return j;const {data:signed}=await db.storage.from(bucket).createSignedUrl(path(user.id,j.id),900);return {...j,url:signed?.signedUrl??null}}));const {data:allowance,error:limitError}=await db.rpc("klin_media_user_allowance",{p_user:user.id});if(limitError||!allowance||!Number.isInteger(allowance.images)||!Number.isInteger(allowance.videos))throw Error("Media allowance unavailable");return reply({jobs,shared:shared(),imageProvider:cloudflareImageConfig()?"gemini + cloudflare fallback":"gemini",paid,imageCost:paid?8:10,videoCost:paid?25:30,imageLimit:allowance.images,videoLimit:allowance.videos,sharedImageLimit:testImageAccount(user)?25:20,sharedVideoLimit:5});}catch{return reply({error:"Media service unavailable."},503)}}
type Part={type?:string;data?:string;mime_type?:string;uri?:string};
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 let db:ReturnType<typeof createSupabaseAdminClient>|null=null,userId:string|null=null,id:string|null=null,finished=false,uploaded=false;
 try{
 const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);if(!user.email_confirmed_at)return reply({error:"Verify your email before creating media."},403);
 if(!await acceptedPreviewTerms(user.id))return reply({error:"Accept the current Klin preview terms first."},403);
 const p=await readLimitedJson(request,16000);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b.prompt!=="string"||b.prompt.trim().length<1||b.prompt.length>3000||!["image","video"].includes(String(b.kind))||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)||typeof b.own!=="boolean"||b.confirmed!==true)return reply({error:"Describe your media and confirm its Gem cost."},400);
 const kind=b.kind as "image"|"video";const own=b.own;const useTestImage=kind==="image"&&!own&&testImageAccount(user);const key=own?request.headers.get("x-gemini-api-key")?.trim():shared()?process.env.GEMINI_API_KEY?.trim():undefined;
 if(!key||key.length<20||key.length>256||/\s/.test(key)){console.warn("Klin media credentials unavailable",{kind,testImage:useTestImage});return reply({error:"Image or video creation is unavailable right now."},503);}
 db=createSupabaseAdminClient();userId=user.id;
 const grant=await refreshPlanGems(user);if(grant.error)return reply({error:"Could not refresh Gems."},503);
 if(b.expected_cost!==undefined){const {data:subs,error:se}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(se)return reply({error:"Unable to verify price."},503);const paid=(subs??[]).some(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>Date.now()));const expected=own?(kind==="image"?3:5):kind==="image"?(paid?8:10):(paid?25:30);if(b.expected_cost!==expected)return reply({error:"Gem price changed. Review the updated price and try again."},409);}
 const {data:cost,error}=await db.rpc(useTestImage?"klin_reserve_preview_image":"klin_reserve_media",{p_user:user.id,p_id:b.id,p_kind:kind,p_own:own});if(error){const m=error.message??"";
 if(/insufficient/i.test(m))return reply({error:"Not enough wallet Gems.",reason:"gems"},402);
 if(/duplicate|pending/i.test(m))return reply({error:"This request is already submitted or another generation is pending. Check creation history.",reason:"pending"},409);
 if(/shared/i.test(m)&&/limit/i.test(m))return reply({error:"Klin's shared image or video allowance is temporarily full. Your Gems are unchanged.",reason:"capacity"},429);
 if(/limit/i.test(m))return reply({error:"Your rolling 24-hour creation allowance or retry safeguard has been reached. Your Gems are unchanged.",reason:"allowance"},429);
 return reply({error:"Could not reserve Gems."},503);
 }
 id=b.id;
 if(b.expected_cost!==undefined&&cost!==b.expected_cost)return reply({error:"Gem price changed. Reserved Gems will be refunded."},409);
 const model=kind==="image"?"gemini-3.1-flash-image":"gemini-omni-1.2-flash";
 // Image-only models interpret every word of the prompt as visual content. Never include internal policy text, branding, or chat instructions in an artwork prompt. Native provider moderation remains enabled; the secondary image route also explicitly enables its safety checker.
 const artworkPrompt=b.prompt.trim();
 const safePrompt=kind==="image"?artworkPrompt:KLIN_V7_SAFETY_POLICY+"\nGenerate only lawful, non-abusive original media. Do not create sexual imagery of minors, non-consensual intimate imagery, deceptive impersonation, or targeted harassment.\nUser request:\n"+artworkPrompt;
 const format=kind==="image"?{type:"image",mime_type:"image/png",image_size:"1K",aspect_ratio:"1:1"}:{type:"video",duration:"3s",resolution:"360p",aspect_ratio:"16:9"};
 let provider="gemini",fallbackImage:string|null=null;
 const response=await fetch(kind==="image"?"https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent":"https://generativelanguage.googleapis.com/v1beta/interactions",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key,...(kind==="video"?{"Api-Revision":"2026-05-20"}:{})},body:JSON.stringify(kind==="image"?{contents:[{role:"user",parts:[{text:artworkPrompt}]}],generationConfig:{responseModalities:["IMAGE"],imageConfig:{aspectRatio:"1:1",imageSize:"1K"}}}:{model,input:[{type:"text",text:safePrompt}],response_format:format,store:false}),signal:AbortSignal.timeout(kind==="video"?240000:150000),cache:"no-store"});
 console.info("Klin Gemini media response",{kind,model,status:response.status});

 const cf=cloudflareImageConfig();
 if(cf&&canFallbackImage({kind,own,status:response.status,prompt:artworkPrompt})){
  try{fallbackImage=await generateCloudflareImage(artworkPrompt,cf);if(fallbackImage)provider="cloudflare";}catch{console.warn("Klin image fallback unavailable");}
 }
 if(!response.ok&&!fallbackImage){
  let code="unknown";try{const errorBody=await response.json() as {error?:{status?:string;code?:string|number}};const value=errorBody.error?.status??errorBody.error?.code;if(typeof value==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(value))code=value}catch{}
  console.warn("Klin media generation rejected",{kind,status:response.status,code,provider:"gemini"});
  return reply({reason:response.status===429?"capacity":"provider",error:response.status===429?"Gemini has reached its request or usage limit. Your reserved Gems will be refunded.": "Gemini could not complete this creation. Your reserved Gems will be refunded."},response.status===429?429:502);
 }
 const result=(fallbackImage?{}:await response.json()) as {data?:{b64_json?:string}[];output_image?:Part;output_video?:Part;steps?:{type?:string;content?:Part[]}[];candidates?:{content?:{parts?:{inlineData?:{data?:string;mimeType?:string};thought?:boolean}[]};finishReason?:string}[]};
 const inline=kind==="image"?result.candidates?.flatMap(c=>c.content?.parts??[]).find(p=>!p.thought&&p.inlineData?.mimeType?.startsWith("image/")&&p.inlineData.data)?.inlineData:undefined;
 const part=fallbackImage?{data:fallbackImage,mime_type:"image/jpeg"}:kind==="image"?(inline?{data:inline.data,mime_type:inline.mimeType}:undefined):result.output_video??result.steps?.filter(s=>s.type==="model_output").flatMap(s=>s.content??[]).find(s=>s.type==="video"&&s.data);
 if(!part?.data||part.data.length>34000000){console.warn("Klin media response missing usable output",{kind});return reply({error:"Creation did not return a usable result. Please try again."},502);}
 const bytes=Buffer.from(part.data,"base64");if(bytes.length>25000000||bytes.length<12)return reply({error:"Media size unsupported."},502);
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;const mp4=bytes.subarray(4,8).toString("ascii")==="ftyp";
 const mime=kind==="image"?(png?"image/png":jpeg?"image/jpeg":null):mp4?"video/mp4":null;
 if(!mime)return reply({error:"Invalid generated media."},502);
 const upload=await db.storage.from(bucket).upload(path(user.id,id),bytes,{contentType:mime,upsert:false});if(upload.error)return reply({error:"Could not store generated media. Gems will be refunded."},503);uploaded=true;
 const settle=await db.rpc("klin_finish_media",{p_user:user.id,p_id:id,p_success:true,p_mime:mime,p_size:bytes.length});if(settle.error)return reply({error:"Could not finalize your media."},503);finished=true;
 const {data:signed}=await db.storage.from(bucket).createSignedUrl(path(user.id,id),900);
 return reply({id,kind,cost,mime,provider,url:signed?.signedUrl??null});
 }catch(e){console.warn("Klin media request interrupted",{name:e instanceof Error?e.name:"unknown"});return reply({error:"Generation interrupted or unavailable. Check your media history."},503)}finally{if(db&&userId&&id&&!finished){try{if(uploaded)await db.storage.from(bucket).remove([path(userId,id)]);const {error}=await db.rpc("klin_finish_media",{p_user:userId,p_id:id,p_success:false,p_mime:null,p_size:null});if(error)console.warn("Media refund reconciliation needed")}catch{console.warn("Media refund reconciliation needed")}}}
}
