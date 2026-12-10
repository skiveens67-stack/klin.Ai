// One reservation, bounded provider attempts. Never bypass safety rejection or redraw an edit from text alone.
import {cloudflareImageConfig,generateCloudflareImage} from "./cloudflare-image.ts";
import sharp from "sharp";
import {mediaSafetyPrompt} from "./klin-media-safety.ts";
type Source={bytes:Buffer;mime:"image/png"|"image/jpeg";canvaUrl?:string};
type Output={provider:string;data:string};
type Attempt={status:"ready";output:Output}|{status:"capacity"|"blocked"|"unavailable"};
const capacity=(s:number)=>s===429||s===503;
const keyOk=(v:string|undefined):v is string=>!!v&&v.length>=20&&v.length<=512&&!/\s/.test(v);
export function imageConfig(env:NodeJS.ProcessEnv=process.env){
 const openaiKey=env.OPENAI_API_KEY?.trim(),openaiModel=env.KLIN_OPENAI_IMAGE_MODEL?.trim()||"gpt-image-2";
 const openai=env.KLIN_OPENAI_IMAGE_ENABLED==="true"&&env.KLIN_OPENAI_IMAGE_BUDGET_APPROVED==="true"&&keyOk(openaiKey)&&/^(gpt-image-[a-z0-9.-]+|chatgpt-image-latest)$/i.test(openaiModel)?{key:openaiKey,model:openaiModel}:null;
 const canvaKey=env.KLIN_CANVA_SERVICE_TOKEN?.trim(),hosts=(env.KLIN_CANVA_IMAGE_DOWNLOAD_HOSTS??"").split(",").map(x=>x.trim().toLowerCase()).filter(x=>/^[a-z0-9.-]+$/.test(x)&&x.includes("."));
 const canva=env.KLIN_CANVA_IMAGE_PREVIEW_ENABLED==="true"&&env.KLIN_CANVA_IMAGE_BUDGET_APPROVED==="true"&&keyOk(canvaKey)&&hosts.length?{key:canvaKey,hosts}:null;
 const gemini=(env.KLIN_SHARED_MEDIA_ENABLED==="true"||env.KLIN_SHARED_IMAGE_ENABLED==="true")&&keyOk(env.GEMINI_API_KEY?.trim())?env.GEMINI_API_KEY!.trim():null;
 return {openai,canva,gemini,cloudflare:cloudflareImageConfig(env)};
}
export function validImageBytes(bytes:Buffer){if(bytes.length<12||bytes.length>25000000)return false;return bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||(bytes[0]===255&&bytes[1]===216&&bytes[2]===255);}
export async function decodedImageMime(bytes:Buffer):Promise<"image/png"|"image/jpeg"|null>{
 if(!validImageBytes(bytes))return null;
 const png=bytes[0]===137;
 if(png&&!bytes.subarray(-12).equals(Buffer.from("0000000049454e44ae426082","hex")))return null;
 if(!png&&(bytes.at(-2)!==255||bytes.at(-1)!==217))return null;
 try{
  const decoder=sharp(bytes,{failOn:"warning",limitInputPixels:16777216});
  const metadata=await decoder.metadata();
  if(metadata.format!==(png?"png":"jpeg")||!metadata.width||!metadata.height)return null;
  // Force full pixel decoding before accepting a completed provider result.
  await decoder.stats();
  return png?"image/png":"image/jpeg";
 }catch{return null;}
}
async function result(provider:string,data:unknown):Promise<Attempt>{
 if(typeof data!=="string"||data.length>34000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||!await decodedImageMime(Buffer.from(data,"base64")))return {status:"unavailable"};
 return {status:"ready",output:{provider,data}};
}
function rejected(status:number):Attempt{return {status:capacity(status)?"capacity":"blocked"}}
export async function openaiImage(prompt:string,source:Source|undefined,config:{key:string;model:string},fetcher:typeof fetch=fetch):Promise<Attempt>{
 const headers:Record<string,string>={Authorization:"Bearer "+config.key};let body:BodyInit;
 if(source){const form=new FormData();form.set("model",config.model);form.set("prompt",prompt);form.set("image",new Blob([new Uint8Array(source.bytes)],{type:source.mime}),source.mime==="image/png"?"source.png":"source.jpg");form.set("n","1");form.set("size","1024x1024");form.set("moderation","auto");body=form;}
 else{headers["Content-Type"]="application/json";body=JSON.stringify({model:config.model,prompt,n:1,size:"1024x1024",moderation:"auto"});}
 try{const r=await fetcher("https://api.openai.com/v1/images/"+(source?"edits":"generations"),{method:"POST",headers,body,signal:AbortSignal.timeout(60000),cache:"no-store",redirect:"error"});if(!r.ok)return rejected(r.status);
 const data=await r.json() as {data?:{b64_json?:string}[]};return result("openai",data.data?.[0]?.b64_json);
 }catch{return {status:"unavailable"};}
}
async function geminiImage(prompt:string,source:Source|undefined,key:string,fetcher:typeof fetch):Promise<Attempt>{
 try{const parts:({text:string}|{inlineData:{mimeType:string;data:string}})[]=[{text:prompt}];if(source)parts.unshift({inlineData:{mimeType:source.mime,data:source.bytes.toString("base64")}});
 const r=await fetcher("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{responseModalities:["IMAGE"],imageConfig:{aspectRatio:"1:1",imageSize:"1K"}}}),signal:AbortSignal.timeout(60000),cache:"no-store",redirect:"error"});
 if(!r.ok)return rejected(r.status);
 const d=await r.json() as {promptFeedback?:{blockReason?:string};candidates?:{finishReason?:string;content?:{parts?:{thought?:boolean;inlineData?:{data?:string;mimeType?:string}}[]}}[]};
 if(d.promptFeedback?.blockReason||d.candidates?.some(c=>/SAFETY|PROHIBITED|BLOCKLIST|RECITATION/i.test(c.finishReason??"")))return {status:"blocked"};
 const part=d.candidates?.flatMap(c=>c.content?.parts??[]).find(p=>!p.thought&&p.inlineData?.mimeType?.startsWith("image/"));return result("gemini",part?.inlineData?.data);
 }catch{return {status:"unavailable"};}
}
export async function canvaImage(prompt:string,source:Source|undefined,config:{key:string;hosts:string[]},requestId:string,fetcher:typeof fetch=fetch):Promise<Attempt>{
 if(source&&!source.canvaUrl)return {status:"capacity"}; // Never substitute text-only for an edit.
 const base="https://api.canva.com/rest/v1/image-generations",headers={Authorization:"Bearer "+config.key,"Content-Type":"application/json"};
 type Job={id?:string;status?:string;error?:{code?:string};result?:{image?:{url?:string}}};
 try{
 const r=await fetcher(base,{method:"POST",headers,body:JSON.stringify({prompt,idempotency_key:requestId,asset_upload:{type:"none"},...(source?{model:"craft_v1_2k",images:[{type:"url",url:source.canvaUrl}]}:{aspect_ratio:"square"})}),signal:AbortSignal.timeout(10000),redirect:"error"});
 if(!r.ok)return rejected(r.status);
 let job=((await r.json()) as {job?:Job}).job;
 for(let i=0;i<12&&job?.status==="in_progress";i++){if(!job.id||! /^[a-zA-Z0-9_-]{1,200}$/.test(job.id))return {status:"unavailable"};await new Promise(resolve=>setTimeout(resolve,2000));const poll=await fetcher(base+"/"+encodeURIComponent(job.id),{headers,signal:AbortSignal.timeout(3000),redirect:"error"});if(!poll.ok)return {status:"unavailable"};job=((await poll.json()) as {job?:Job}).job;}
 if(job?.status==="failed")return {status:["model_not_available","model_retired"].includes(job.error?.code??"")?"capacity":"blocked"};
 if(job?.status!=="success"||!job.result?.image?.url)return {status:"unavailable"};
 const u=new URL(job.result.image.url);if(u.protocol!=="https:"||u.username||u.password||u.port||!config.hosts.includes(u.hostname.toLowerCase()))return {status:"unavailable"};
 const image=await fetcher(u,{signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});if(!image.ok||!image.body)return {status:"unavailable"};
 const reader=image.body.getReader(),chunks:Uint8Array[]=[];let size=0;for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>25000000){await reader.cancel();return {status:"unavailable"};}chunks.push(x.value);}
 return result("canva",Buffer.concat(chunks).toString("base64"));
 }catch{return {status:"unavailable"};}
}
// Reject a returned copy of the original, including a lossless re-encoding.
async function validateEditedResult(outcome:Attempt,source:Source|undefined):Promise<Attempt>{
 if(!source||outcome.status!=="ready")return outcome;
 try{
  const output=Buffer.from(outcome.output.data,"base64");
  if(output.equals(source.bytes))return {status:"unavailable"};
  const pixels=(bytes:Buffer)=>sharp(bytes,{failOn:"warning",limitInputPixels:16777216}).rotate().toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const [before,after]=await Promise.all([pixels(source.bytes),pixels(output)]);
  if(before.info.width===after.info.width&&before.info.height===after.info.height&&before.data.equals(after.data))return {status:"unavailable"};
  return outcome;
 }catch{return {status:"unavailable"};}
}
export async function routeImage(input:{prompt:string;source?:Source;ownKey?:string;id:string},config=imageConfig(),fetcher:typeof fetch=fetch):Promise<Attempt>{
 const source=input.source;let prompt:string;try{prompt=mediaSafetyPrompt(input.prompt,!!source)}catch{return {status:"blocked"};}
 if(input.ownKey)return validateEditedResult(await geminiImage(prompt,source,input.ownKey,fetcher),source);
 const attempts:(()=>Promise<Attempt>)[]=[];
 if(source&&config.canva&&source.canvaUrl)attempts.push(()=>canvaImage(prompt,source,config.canva!,input.id,fetcher));
 if(config.openai)attempts.push(()=>openaiImage(prompt,source,config.openai!,fetcher));
 if(config.gemini)attempts.push(()=>geminiImage(prompt,source,config.gemini!,fetcher));
 if(!source&&config.canva)attempts.push(()=>canvaImage(prompt,undefined,config.canva!,input.id,fetcher));
 if(!source&&config.cloudflare&&prompt.length<=2048)attempts.push(async()=>{try{return result("cloudflare",await generateCloudflareImage(prompt,config.cloudflare!,fetcher));}catch{return {status:"unavailable"};}});
 // Only try a different provider after explicit capacity refusal. Ambiguous timeout, safety rejection and invalid outputs stop to avoid double spend or policy evasion.
 for(const attempt of attempts){const outcome=await attempt();if(outcome.status!=="capacity")return validateEditedResult(outcome,source);}
 return {status:"capacity"};
}
