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
const testImageAccount=(user:{id:string;email_confirmed_at?:string|null})=>process.env.VERCEL_ENV==="preview"&&user.id==="7b81bdb2-9003-41f7-9066-165fccc3ea38"&&Boolean(user.email_confirmed_at);
const testGatewayKey=()=>process.env.AI_GATEWAY_API_KEY?.trim()||process.env.VERCEL_OIDC_TOKEN?.trim();
const testFalKey=()=>process.env.FAL_KEY?.trim();

export async function GET(request:Request){try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);const db=createSupabaseAdminClient();const id=new URL(request.url).searchParams.get("id");if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({error:"Invalid media id."},400);let query=db.from("klin_media_generations").select("id,kind,state,cost,mime,created_at").eq("user_id",user.id);if(id)query=query.eq("id",id);const {data,error}=await query.order("created_at",{ascending:false}).limit(id?1:30);if(error)throw Error();const {data:subs,error:se}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(se)throw Error();const paid=(subs??[]).some(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>Date.now()));const jobs=await Promise.all((data??[]).map(async j=>{if(j.state!=="ready")return j;const {data:signed}=await db.storage.from(bucket).createSignedUrl(path(user.id,j.id),900);return {...j,url:signed?.signedUrl??null}}));const {data:allowance,error:limitError}=await db.rpc("klin_media_user_allowance",{p_user:user.id});if(limitError||!allowance||!Number.isInteger(allowance.images)||!Number.isInteger(allowance.videos))throw Error("Media allowance unavailable");return reply({jobs,shared:shared()||Boolean(testImageAccount(user)&&(testGatewayKey()||testFalKey())),paid,imageCost:paid?8:10,videoCost:paid?25:30,imageLimit:allowance.images,videoLimit:allowance.videos,sharedImageLimit:20,sharedVideoLimit:5});}catch{return reply({error:"Media service unavailable."},503)}}
type Part={type?:string;data?:string;mime_type?:string;uri?:string};
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 let db:ReturnType<typeof createSupabaseAdminClient>|null=null,userId:string|null=null,id:string|null=null,finished=false,uploaded=false;
 try{
 const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);if(!user.email_confirmed_at)return reply({error:"Verify your email before creating media."},403);
 if(!await acceptedPreviewTerms(user.id))return reply({error:"Accept the current Klin preview terms first."},403);
 const p=await readLimitedJson(request,16000);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b.prompt!=="string"||b.prompt.trim().length<1||b.prompt.length>3000||!["image","video"].includes(String(b.kind))||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)||typeof b.own!=="boolean"||b.confirmed!==true)return reply({error:"Describe your media and confirm its Gem cost."},400);
 const kind=b.kind as "image"|"video";const own=b.own;const useTestImage=kind==="image"&&!own&&testImageAccount(user);const key=useTestImage?testGatewayKey():own?request.headers.get("x-gemini-api-key")?.trim():shared()?process.env.GEMINI_API_KEY?.trim():undefined;
 if((!key||key.length<20||key.length>(useTestImage?8192:256)||/\s/.test(key))&&!(useTestImage&&testFalKey())){console.warn("Klin media credentials unavailable",{kind,testImage:useTestImage});return reply({error:"Image or video creation is unavailable right now."},503);}
 db=createSupabaseAdminClient();userId=user.id;
 const grant=await refreshPlanGems(user);if(grant.error)return reply({error:"Could not refresh Gems."},503);
 if(b.expected_cost!==undefined){const {data:subs,error:se}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(se)return reply({error:"Unable to verify price."},503);const paid=(subs??[]).some(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>Date.now()));const expected=own?(kind==="image"?3:5):kind==="image"?(paid?8:10):(paid?25:30);if(b.expected_cost!==expected)return reply({error:"Gem price changed. Review the updated price and try again."},409);}
 const {data:cost,error}=await db.rpc("klin_reserve_media",{p_user:user.id,p_id:b.id,p_kind:kind,p_own:own});if(error){const m=error.message??"";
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
 let response:Response;
 if(useTestImage){
   // Use one provider request at a time; fall back only on explicit operational errors,
   // never on a safety refusal, invalid prompt, or uncertain network timeout.
   response=key?await fetch("https://ai-gateway.vercel.sh/v1/images/generations",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify({model:"openai/gpt-image-2",prompt:safePrompt}),signal:AbortSignal.timeout(110000),cache:"no-store"}):new Response(null,{status:401});
   console.info("Klin test image gateway status",{status:response.status});
   const fallbackKey=testFalKey();
   if(!response.ok&&fallbackKey&&[401,402,429,502,503,504].includes(response.status)){
     // Use the preconfigured secondary service exclusively for this test account.
     const alternative=await fetch("https://fal.run/fal-ai/flux/schnell",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Key "+fallbackKey},body:JSON.stringify({prompt:safePrompt,image_size:"square_hd",num_images:1,num_inference_steps:4,output_format:"png",enable_safety_checker:true,sync_mode:true}),signal:AbortSignal.timeout(95000),cache:"no-store"});
     console.info("Klin test image secondary status",{status:alternative.status});
     if(alternative.ok){
       const out=await alternative.json() as {images?:{url?:string}[];has_nsfw_concepts?:boolean[]};
       const uri=out.images?.[0]?.url;
       const match=typeof uri==="string"&&uri.length<34000100?uri.match(/^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$/):null;
       response=out.has_nsfw_concepts?.some(Boolean)?new Response(null,{status:422}):match?new Response(JSON.stringify({data:[{b64_json:match[1]}]}),{status:200}):new Response(null,{status:502});
     }else response=alternative;
   }
 }else {
  if(!key)return reply({error:"Image or video creation is unavailable right now."},503);
  response=await fetch(kind==="image"?"https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent":"https://generativelanguage.googleapis.com/v1beta/interactions",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key,...(kind==="video"?{"Api-Revision":"2026-05-20"}:{})},body:JSON.stringify(kind==="image"?{contents:[{role:"user",parts:[{text:artworkPrompt}]}],generationConfig:{responseModalities:["IMAGE"],imageConfig:{aspectRatio:"1:1",imageSize:"1K"}}}:{model,input:[{type:"text",text:safePrompt}],response_format:format,store:false}),signal:AbortSignal.timeout(kind==="video"?240000:150000),cache:"no-store"});
 }

 if(!response.ok){
  let code="unknown";try{const errorBody=await response.json() as {error?:{status?:string;code?:string|number}};const value=errorBody.error?.status??errorBody.error?.code;if(typeof value==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(value))code=value}catch{}
  console.warn("Klin media generation rejected",{kind,status:response.status,code,testImage:useTestImage});
  return reply({reason:response.status===429?"capacity":"provider",error:response.status===429?"The image or video provider is temporarily at capacity. Your reserved Gems will be refunded.": "Image or video creation did not complete. Please try again."},response.status===429?429:502);
 }
 const result=await response.json() as {data?:{b64_json?:string}[];output_image?:Part;output_video?:Part;steps?:{type?:string;content?:Part[]}[];candidates?:{content?:{parts?:{inlineData?:{data?:string;mimeType?:string};thought?:boolean}[]};finishReason?:string}[]};
 const inline=kind==="image"?result.candidates?.flatMap(c=>c.content?.parts??[]).find(p=>!p.thought&&p.inlineData?.mimeType?.startsWith("image/")&&p.inlineData.data)?.inlineData:undefined;
 const part=useTestImage?{data:result.data?.[0]?.b64_json}:kind==="image"?(inline?{data:inline.data,mime_type:inline.mimeType}:undefined):result.output_video??result.steps?.filter(s=>s.type==="model_output").flatMap(s=>s.content??[]).find(s=>s.type==="video"&&s.data);
 if(!part?.data||part.data.length>34000000){console.warn("Klin media response missing usable output",{kind});return reply({error:"Creation did not return a usable result. Please try again."},502);}
 const bytes=Buffer.from(part.data,"base64");if(bytes.length>25000000||bytes.length<12)return reply({error:"Media size unsupported."},502);
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;const mp4=bytes.subarray(4,8).toString("ascii")==="ftyp";
 const mime=kind==="image"?(png?"image/png":jpeg?"image/jpeg":null):mp4?"video/mp4":null;
 if(!mime)return reply({error:"Invalid generated media."},502);
 const upload=await db.storage.from(bucket).upload(path(user.id,id),bytes,{contentType:mime,upsert:false});if(upload.error)return reply({error:"Could not store generated media. Gems will be refunded."},503);uploaded=true;
 const settle=await db.rpc("klin_finish_media",{p_user:user.id,p_id:id,p_success:true,p_mime:mime,p_size:bytes.length});if(settle.error)return reply({error:"Could not finalize your media."},503);finished=true;
 const {data:signed}=await db.storage.from(bucket).createSignedUrl(path(user.id,id),900);
 return reply({id,kind,cost,mime,url:signed?.signedUrl??null});
 }catch(e){console.warn("Klin media request interrupted",{name:e instanceof Error?e.name:"unknown"});return reply({error:"Generation interrupted or unavailable. Check your media history."},503)}finally{if(db&&userId&&id&&!finished){try{if(uploaded)await db.storage.from(bucket).remove([path(userId,id)]);const {error}=await db.rpc("klin_finish_media",{p_user:userId,p_id:id,p_success:false,p_mime:null,p_size:null});if(error)console.warn("Media refund reconciliation needed")}catch{console.warn("Media refund reconciliation needed")}}}
}
