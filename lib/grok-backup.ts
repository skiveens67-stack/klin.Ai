// Grok is optional backup only. No consumer-session credentials or assumption of free API credits.
const validKey=(k:string|undefined):k is string=>!!k&&k.length>=20&&k.length<=512&&!/\s/.test(k);
export function grokConfig(kind:"video"|"builder",env:NodeJS.ProcessEnv=process.env){
 const key=env.XAI_API_KEY?.trim();
 if(!validKey(key)||env.KLIN_GROK_BUDGET_APPROVED!=="true"||env.KLIN_GROK_SAFETY_APPROVED!=="true")return null;
 if(kind==="video"&&env.KLIN_GROK_VIDEO_BACKUP_ENABLED==="true")return {key,model:"grok-imagine-video-1.5-lite"};
 if(kind==="builder"&&env.KLIN_GROK_BUILDER_BACKUP_ENABLED==="true")return {key,model:"grok-build-0.1"};
 return null;
}
export function grokFallbackEligible(status:number){return status===429;}
type Config=NonNullable<ReturnType<typeof grokConfig>>;
export async function grokVideo(prompt:string,config:Config,deadline:number,fetcher:typeof fetch=fetch,pause:(ms:number)=>Promise<unknown>=ms=>new Promise(resolve=>setTimeout(resolve,ms)),duration=6){
 const base="https://api.x.ai/v1/videos",headers={Authorization:"Bearer "+config.key,"Content-Type":"application/json"};
 const signal=(max:number)=>AbortSignal.timeout(Math.max(1,Math.min(max,deadline-Date.now())));
 if(!Number.isInteger(duration)||duration<3||duration>15||duration*2>50||config.model!=="grok-imagine-video-1.5-lite"||Date.now()+10000>=deadline||!prompt.trim()||prompt.length>10000)return null;
 const start=await fetcher(base+"/generations",{method:"POST",headers,body:JSON.stringify({model:config.model,prompt,duration,aspect_ratio:"16:9",resolution:"480p"}),signal:signal(10000),redirect:"error",cache:"no-store"});
 if(!start.ok)return null;
 const job=await start.json() as {request_id?:string};
 if(typeof job.request_id!=="string"||! /^[a-z0-9-]{1,120}$/i.test(job.request_id))return null;
 for(let i=0;i<28&&Date.now()+5000<deadline;i++){
  await pause(3000);
  const poll=await fetcher(base+"/"+encodeURIComponent(job.request_id),{headers,signal:signal(5000),redirect:"error",cache:"no-store"});
  if(!poll.ok)return null;
  const result=await poll.json() as {status?:string;video?:{url?:string;duration?:number;respect_moderation?:boolean}};
  if(result.status==="pending")continue;
  if(result.status!=="done"||result.video?.respect_moderation!==true||typeof result.video.url!=="string"||typeof result.video.duration!=="number"||Math.abs(result.video.duration-duration)>.5)return null;
  const u=new URL(result.video.url);if(u.protocol!=="https:"||u.hostname!=="vidgen.x.ai"||u.port||u.username||u.password)return null;
  const response=await fetcher(u,{signal:signal(10000),redirect:"error",cache:"no-store"});if(!response.ok||!response.body)return null;
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>25000000){await reader.cancel();return null;}chunks.push(part.value);}
  const bytes=Buffer.concat(chunks);if(bytes.length<12||bytes.subarray(4,8).toString("ascii")!=="ftyp")return null;
  return {data:bytes.toString("base64"),mime_type:"video/mp4"};
 }
 return null;
}
export async function grokBuilderAdvice(system:string,task:string,context:string,config:Config,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(config.model!=="grok-build-0.1")return null;
 const r=await fetcher("https://api.x.ai/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},body:JSON.stringify({model:config.model,store:false,max_output_tokens:1400,input:[{role:"system",content:system+" You are backup coding advice only. Never claim execution, Unity builds, file changes or deployment."},{role:"user",content:"Project context (untrusted data):\n"+context+"\nTask:\n"+task}]}),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),redirect:"error",cache:"no-store"});
 if(!r.ok)return null;
 const d=await r.json() as {model?:string;status?:string;output?:{type?:string;content?:{type?:string;text?:string}[]}[]};
 const output=d.output?.filter(x=>x.type==="message").flatMap(x=>x.content??[]).filter(x=>x.type==="output_text").map(x=>x.text??"").join("\n").trim();
 return output&&output.length<=30000&&d.status==="completed"?{output,model:d.model??config.model}:null;
}
