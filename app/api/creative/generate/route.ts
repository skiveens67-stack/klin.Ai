import {savedLibraryMatch} from "@/lib/klin-art-library";
import {videoSeconds} from "@/lib/video-duration";
import {grokConfig,grokFallbackEligible,grokVideo} from "@/lib/grok-backup";
import {imageConfig,routeImage,validImageBytes} from "@/lib/image-providers";
import {reconcileFailedMedia} from "@/lib/klin-media-reconciliation";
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
const videoShared=()=>shared()||!!grokConfig("video");
const imageShared=()=>{const c=imageConfig();return !!(c.openai||c.gemini||c.canva||c.cloudflare)};

// Temporary preview-only test route. Authorization uses the verified auth user ID,
// never a browser-provided email or editable profile attribute.
const testImageAccount=isPreviewOwner;
// Preview owner retains the existing bounded allowance; fallback is opt-in and uses the same reservation.

export async function GET(request:Request){try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);const db=createSupabaseAdminClient();const id=new URL(request.url).searchParams.get("id");if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({error:"Invalid media id."},400);let query=db.from("klin_media_generations").select("id,kind,state,cost,mime,created_at").eq("user_id",user.id);if(id)query=query.eq("id",id);const {data,error}=await query.order("created_at",{ascending:false}).limit(id?1:30);if(error)throw Error();const {data:subs,error:se}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(se)throw Error();const paid=(subs??[]).some(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>Date.now()));const jobs=await Promise.all((data??[]).map(async j=>{if(j.state!=="ready")return j;const {data:signed}=await db.storage.from(bucket).createSignedUrl(path(user.id,j.id),900);return {...j,url:signed?.signedUrl??null}}));const {data:allowance,error:limitError}=await db.rpc("klin_media_user_allowance",{p_user:user.id});if(limitError||!allowance||!Number.isInteger(allowance.images)||!Number.isInteger(allowance.videos))throw Error("Media allowance unavailable");const {data:wallet,error:walletError}=await db.from("wallets").select("purchased_gems").eq("user_id",user.id).maybeSingle();if(walletError)throw Error();return reply({jobs,videoPurchasedOnly:!paid,purchasedGems:Number(wallet?.purchased_gems??0),shared:videoShared()||imageShared(),imageShared:imageShared(),videoShared:videoShared(),videoSeconds:videoSeconds(subs??[]),paid,imageCost:paid?8:10,videoCost:paid?25:30,imageLimit:allowance.images,videoLimit:allowance.videos,sharedImageLimit:testImageAccount(user)?25:20,sharedVideoLimit:5});}catch{return reply({error:"Media service unavailable."},503)}}
type Part={type?:string;data?:string;mime_type?:string;uri?:string};
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 const deadline=Date.now()+270000;
 let db:ReturnType<typeof createSupabaseAdminClient>|null=null,userId:string|null=null,id:string|null=null,finished=false,uploaded=false;
 try{
 const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required."},401);if(!user.email_confirmed_at)return reply({error:"Verify your email before creating media."},403);
 if(!await acceptedPreviewTerms(user.id))return reply({error:"Accept the current Klin preview terms first."},403);
 const p=await readLimitedJson(request,16000);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;
 if(!b||typeof b.prompt!=="string"||b.prompt.trim().length<1||b.prompt.length>3000||!["image","video"].includes(String(b.kind))||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)||typeof b.own!=="boolean"||b.confirmed!==true)return reply({error:"Describe your media and confirm its Gem cost."},400);
 const kind=b.kind as "image"|"video";const own=b.own;
 // A capacity-only saved result: no private images, no new generation claim or alternate provider after policy rejection.
 const savedId=kind==="image"&&!own&&b.source_image_id===undefined&&b.shared_source_id===undefined?savedLibraryMatch(b.prompt):null;
 async function savedResult(){
  if(!savedId||typeof b?.id!=="string")return null;
  const admin=createSupabaseAdminClient();const {data:m,error}=await admin.from("messages").select("metadata").eq("id",b.id).eq("user_id",user!.id).eq("role","assistant").maybeSingle();
  const meta=m?.metadata,req=meta?.creation_request;
  if(error||!req||req.kind!=="image"||req.prompt!==b.prompt||req.sourceImageId||req.sharedSourceId||req.sharedArtId)return null;
  const {error:write}=await admin.from("messages").update({metadata:{...meta,creation_request:{...req,libraryArtId:savedId}}}).eq("id",b.id).eq("user_id",user!.id).eq("role","assistant");
  if(write)return null;
  return reply({kind:"image",libraryArtId:savedId,cost:0,reused:true});
 }
 const useTestImage=kind==="image"&&!own&&testImageAccount(user);const key=own?request.headers.get("x-gemini-api-key")?.trim():shared()?process.env.GEMINI_API_KEY?.trim():undefined;
 if(own&&(!key||key.length<20||key.length>256||/\s/.test(key))||(!own&&kind==="video"&&!videoShared())||(!own&&kind==="image"&&!imageShared())){if(!own&&kind==="image"){const saved=await savedResult();if(saved)return saved;}console.warn("Klin media credentials unavailable",{kind,testImage:useTestImage});return reply({error:"Image or video creation is unavailable right now."},503);}
 db=createSupabaseAdminClient();userId=user.id;
 let sourceId=b.source_image_id;let sourceUser=user.id;const sharedSource=b.shared_source_id;
 if(sharedSource!==undefined){if(sourceId!==undefined||kind!=="image"||typeof sharedSource!=="string"||! /^[0-9a-f-]{36}$/i.test(sharedSource))return reply({error:"Invalid shared source."},400);const {data,error}=await db.from("klin_shared_art").select("source_image_id,source_user_id").eq("id",sharedSource).is("revoked_at",null).maybeSingle();if(error||!data)return reply({error:"Approved shared artwork is unavailable."},404);sourceId=data.source_image_id;sourceUser=data.source_user_id;}
 let source:{bytes:Buffer;mime:"image/png"|"image/jpeg";canvaUrl?:string}|undefined;
 if(sourceId!==undefined){if(kind!=="image"||typeof sourceId!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sourceId)||sourceId===b.id)return reply({error:"Choose a previous image to edit."},400);
 const original=await db.from("klin_media_generations").select("id,mime,size_bytes").eq("user_id",sourceUser).eq("kind","image").eq("state","ready").eq("id",sourceId).maybeSingle();
 if(original.error||!original.data||!["image/png","image/jpeg"].includes(original.data.mime)||!original.data.size_bytes||original.data.size_bytes>10000000)return reply({error:"Original image unavailable for editing."},404);
 const blob=await db.storage.from(bucket).download(path(sourceUser,sourceId));if(blob.error||!blob.data||blob.data.size>10000000)return reply({error:"Original image unavailable."},503);
 const bytes=Buffer.from(await blob.data.arrayBuffer());if(!validImageBytes(bytes))return reply({error:"Original image is invalid."},400);
 source={bytes,mime:original.data.mime as "image/png"|"image/jpeg"};
 if(!own&&imageConfig().canva&&b.allow_canva_source===true){const signed=await db.storage.from(bucket).createSignedUrl(path(sourceUser,sourceId),180);if(signed.data?.signedUrl)source.canvaUrl=signed.data.signedUrl;}
 }
 let duration=3;
 if(kind==="video"){const {data:plans,error:planError}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(planError)return reply({error:"Unable to verify video membership."},503);duration=videoSeconds(plans??[]);}
 const grant=await refreshPlanGems(user);if(grant.error)return reply({error:"Could not refresh Gems."},503);
 if(b.expected_cost!==undefined){const {data:subs,error:se}=await db.from("subscriptions").select("plan_code,status,current_period_end").eq("user_id",user.id);if(se)return reply({error:"Unable to verify price."},503);const paid=(subs??[]).some(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>Date.now()));const expected=own?(kind==="image"?3:5):kind==="image"?(paid?8:10):(paid?25:30);if(b.expected_cost!==expected)return reply({error:"Gem price changed. Review the updated price and try again."},409);}
 const {data:cost,error}=await db.rpc(useTestImage?"klin_reserve_preview_image":"klin_reserve_media",{p_user:user.id,p_id:b.id,p_kind:kind,p_own:own});if(error){const m=error.message??"";
 if(/insufficient/i.test(m))return reply({error:kind==="video"&&!own&&/purchased/i.test(m)?"Not enough Purchased Gems. Buy Gems before generating a shared video.":"Not enough wallet Gems.",reason:"gems"},402);
 if(/duplicate|pending/i.test(m))return reply({error:"This request is already submitted or another generation is pending. Check creation history.",reason:"pending"},409);
 if(/shared/i.test(m)&&/limit/i.test(m)){const saved=await savedResult();if(saved)return saved;return reply({error:"Klin's shared image or video allowance is temporarily full. Your Gems are unchanged.",reason:"capacity"},429);}
 if(/limit/i.test(m))return reply({error:"Your rolling 24-hour creation allowance or retry safeguard has been reached. Your Gems are unchanged.",reason:"allowance"},429);
 return reply({error:"Could not reserve Gems."},503);
 }
 id=b.id;
 if(b.expected_cost!==undefined&&cost!==b.expected_cost)return reply({error:"Gem price changed. Refund is not yet confirmed; check creation history."},409);
 const artworkPrompt=b.prompt.trim();
 let part:Part|undefined;
 if(kind==="image"){
 const outcome=await routeImage({prompt:artworkPrompt,source,id:b.id,ownKey:own?key:undefined});
 if(outcome.status!=="ready"){
 const mediaDb=db,mediaId=id;
 const reconciliation=await reconcileFailedMedia({
 refund:async()=>!(await mediaDb.rpc("klin_finish_media",{p_user:user.id,p_id:mediaId,p_success:false,p_mime:null,p_size:null})).error,
 readState:async()=>{const result=await mediaDb.from("klin_media_generations").select("state").eq("user_id",user.id).eq("id",mediaId).maybeSingle();return result.error?null:result.data?.state??null;}
 });
 const refunded=reconciliation.state==="refunded";
 if(refunded){finished=true;if(outcome.status==="capacity"&&savedId){const saved=await savedResult();if(saved)return saved;}}
 if(reconciliation.state==="ready")finished=true;
 if(reconciliation.needsReview)console.warn("Media refund verification needed",{kind});
 const message=outcome.status==="capacity"?"Image creation is temporarily unavailable.":outcome.status==="blocked"?"This image request could not be accepted.":"No completed image was returned.";
 return reply({reason:outcome.status==="capacity"?"capacity":"provider",refundStatus:refunded?"refunded":"unverified",error:message+(refunded?" Reserved Gems were refunded.":" Refund is not yet confirmed; check your creation history before retrying.")},outcome.status==="capacity"?429:502);
 }
 part={data:outcome.output.data};
 }else{
 const safePrompt=KLIN_V7_SAFETY_POLICY+"\nGenerate only lawful, non-abusive original media. Do not create sexual imagery of minors, non-consensual intimate imagery, deceptive impersonation, or targeted harassment.\nUser request:\n"+artworkPrompt;
 const backup=own?null:grokConfig("video");
 let fallback=!key;
 if(key){
 const response=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key,"Api-Revision":"2026-05-20"},body:JSON.stringify({model:"gemini-omni-1.2-flash",input:[{type:"text",text:safePrompt}],response_format:{type:"video",duration:duration+"s",resolution:"360p",aspect_ratio:"16:9"},store:false}),signal:AbortSignal.timeout(240000),cache:"no-store"});
 if(!response.ok){fallback=!!backup&&grokFallbackEligible(response.status);if(!fallback)return reply({reason:response.status===429?"capacity":"provider",error:"Video creation is temporarily unavailable. Refund is not yet confirmed; check creation history."},response.status===429?429:502);}
 else{const result=await response.json() as {output_video?:Part;steps?:{type?:string;content?:Part[]}[]};part=result.output_video??result.steps?.filter(s=>s.type==="model_output").flatMap(s=>s.content??[]).find(s=>s.type==="video"&&s.data);}
 }
 if(fallback&&backup&&Date.now()+15000<deadline){const video=await grokVideo(safePrompt,backup,deadline,fetch,undefined,duration);if(video){part=video;}}
 if(fallback&&!part?.data)return reply({reason:"capacity",error:"Video backups have no finished result available. Refund is not yet confirmed; check creation history."},429);

 }
 if(!part?.data||part.data.length>34000000){console.warn("Klin media response missing usable output",{kind});return reply({error:"Creation did not return a usable result. Please try again."},502);}
 const bytes=Buffer.from(part.data,"base64");if(bytes.length>25000000||bytes.length<12)return reply({error:"Media size unsupported."},502);
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;const mp4=bytes.subarray(4,8).toString("ascii")==="ftyp";
 const mime=kind==="image"?(png?"image/png":jpeg?"image/jpeg":null):mp4?"video/mp4":null;
 if(!mime)return reply({error:"Invalid generated media."},502);
 const upload=await db.storage.from(bucket).upload(path(user.id,id),bytes,{contentType:mime,upsert:false});if(upload.error)return reply({error:"Could not store generated media. Refund is not yet confirmed; check creation history."},503);uploaded=true;
 const settle=await db.rpc("klin_finish_media",{p_user:user.id,p_id:id,p_success:true,p_mime:mime,p_size:bytes.length});if(settle.error)return reply({error:"Could not finalize your media."},503);finished=true;
 const {data:signed}=await db.storage.from(bucket).createSignedUrl(path(user.id,id),900);
 return reply({id,kind,cost,mime,url:signed?.signedUrl??null});
 }catch(e){console.warn("Klin media request interrupted",{name:e instanceof Error?e.name:"unknown"});return reply({error:"Generation interrupted or unavailable. Check your media history."},503)}finally{if(db&&userId&&id&&!finished){const mediaDb=db,mediaUser=userId,mediaId=id;const reconciliation=await reconcileFailedMedia({refund:async()=>!(await mediaDb.rpc("klin_finish_media",{p_user:mediaUser,p_id:mediaId,p_success:false,p_mime:null,p_size:null})).error,readState:async()=>{const result=await mediaDb.from("klin_media_generations").select("state").eq("user_id",mediaUser).eq("id",mediaId).maybeSingle();return result.error?null:result.data?.state??null;},removeUploaded:uploaded?async()=>!(await mediaDb.storage.from(bucket).remove([path(mediaUser,mediaId)])).error:undefined});if(reconciliation.needsReview)console.warn("Media refund reconciliation needed");}}
}
