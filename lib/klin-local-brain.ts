// Isolated local-only inference client. No hosted provider fallback, tools, or user data.
export type LocalBrainMessage={role:"system"|"user"|"assistant";content:string};
type Env=Record<string,string|undefined>;
export type LocalBrainConfig={endpoint:string;key:string;model:string};
export function localBrainConfig(env:Env=process.env):LocalBrainConfig|null{
 if(env.KLIN_LOCAL_BRAIN_ENABLED!=="true")return null;
 const key=env.KLIN_LOCAL_BRAIN_KEY?.trim(),model=env.KLIN_LOCAL_BRAIN_MODEL?.trim();
 if(!key||key.length<32||key.length>256||!/^[A-Za-z0-9._~-]+$/.test(key)||!model||!/^[a-zA-Z0-9._-]{1,100}$/.test(model))return null;
 // Strict loopback; the prototype cannot send prompts to a remote model.
 const rawPort=env.KLIN_LOCAL_BRAIN_PORT??"8080";
 if(!/^80(?:8[0-9]|9[0-9])$/.test(rawPort))return null;
 return {endpoint:"http://127.0.0.1:"+rawPort+"/v1/chat/completions",key,model};
}
export type LocalBrainResult={state:"ready";text:string}|{state:"disabled"|"invalid"|"busy"|"unavailable"|"cancelled"};
export async function askLocalBrain(messages:readonly LocalBrainMessage[],options:{env?:Env;fetcher?:typeof fetch;signal?:AbortSignal}={}):Promise<LocalBrainResult>{
 const config=localBrainConfig(options.env);
 if(!config)return {state:"disabled"};
 if(options.signal?.aborted)return {state:"cancelled"};
 if(!Array.isArray(messages)||messages.length<1||messages.length>24||
 messages.some(m=>!m||!["system","user","assistant"].includes(m.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>8000)||
 messages.reduce((n,m)=>n+m.content.length,0)>16000||messages.at(-1)?.role!=="user")return {state:"invalid"};
 const fetcher=options.fetcher??fetch;
 try{
 const r=await fetcher(config.endpoint,{method:"POST",headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},body:JSON.stringify({model:config.model,messages:messages.map(m=>({role:m.role,content:m.content})),max_tokens:512,stream:false,temperature:0.3}),redirect:"error",cache:"no-store",signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});
 if(r.status===429||r.status===503)return {state:"busy"};
 if(!r.ok||!r.body)return {state:"unavailable"};
 const reader=r.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();return {state:"unavailable"}}chunks.push(value);}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const result=JSON.parse(new TextDecoder().decode(bytes)) as {choices?:{message?:{content?:unknown}}[]};
 const text=result.choices?.[0]?.message?.content;
 return typeof text==="string"&&text.trim()&&text.length<=16000?{state:"ready",text}:{state:"unavailable"};
 }catch{return {state:options.signal?.aborted?"cancelled":"unavailable"}}
}
