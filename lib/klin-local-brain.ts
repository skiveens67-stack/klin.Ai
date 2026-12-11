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
async function readLocalStream(body:ReadableStream<Uint8Array>,onToken:(token:string)=>void,requireStop:boolean){
 const reader=body.getReader(),decoder=new TextDecoder();
 let buffer="",text="",bytes=0,finished=false;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)return null;
   bytes+=value.byteLength;
   if(bytes>1024*1024)return null;
   buffer+=decoder.decode(value,{stream:true});
   let newline=buffer.indexOf("\n");
   while(newline>=0){
    const line=buffer.slice(0,newline).trimEnd();
    buffer=buffer.slice(newline+1);
    newline=buffer.indexOf("\n");
    if(!line.startsWith("data:"))continue;
    const data=line.slice(5).trimStart();
    if(data==="[DONE]")return finished?text:null;
    const event=JSON.parse(data) as {error?:unknown;choices?:{finish_reason?:string;delta?:{content?:unknown}}[]};
    if(event.error)return null;
    const choice=event.choices?.[0],token=choice?.delta?.content;
    if(typeof token==="string"&&token){
     if(finished||text.length+token.length>16000)return null;
     text+=token;
     onToken(token);
    }
    if(choice?.finish_reason){
     if(choice.finish_reason!=="stop"&&(requireStop||choice.finish_reason!=="length"))return null;
     finished=true;
    }
   }
  }
 }finally{
  try{await reader.cancel();}catch{/* stream already closed */}
  reader.releaseLock();
 }
}

export async function askLocalBrain(messages:readonly LocalBrainMessage[],options:{env?:Env;fetcher?:typeof fetch;signal?:AbortSignal;onToken?:(token:string)=>void;maxTokens?:number;greedy?:boolean;requireStop?:boolean}={}):Promise<LocalBrainResult>{
 const config=localBrainConfig(options.env);
 if(!config)return {state:"disabled"};
 if(options.signal?.aborted)return {state:"cancelled"};
 if(!Array.isArray(messages)||messages.length<1||messages.length>24||
 messages.some(m=>!m||!["system","user","assistant"].includes(m.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>8000)||
 messages.reduce((n,m)=>n+m.content.length,0)>16000||messages.at(-1)?.role!=="user")return {state:"invalid"};
 const maxTokens=options.maxTokens??512;
 if(!Number.isInteger(maxTokens)||maxTokens<1||maxTokens>512)return {state:"invalid"};
 const fetcher=options.fetcher??fetch;
 const rawTimeout=(options.env??process.env).KLIN_LOCAL_BRAIN_TIMEOUT_MS;
 const timeout=rawTimeout===undefined?30000:Number(rawTimeout);
 if(!Number.isSafeInteger(timeout)||timeout<1000||timeout>180000)return {state:"invalid"};
 const deadline=AbortSignal.timeout(timeout);
 try{
 const r=await fetcher(config.endpoint,{method:"POST",headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},body:JSON.stringify({model:config.model,messages:messages.map(m=>({role:m.role,content:m.content})),max_tokens:maxTokens,stream:!!options.onToken,temperature:options.greedy?0:0.3,...(options.greedy?{seed:719,chat_template_kwargs:{enable_thinking:false}}:{})}),redirect:"error",cache:"no-store",signal:options.signal?AbortSignal.any([options.signal,deadline]):deadline});
 if(r.status===429||r.status===503)return {state:"busy"};
 if(!r.ok||!r.body)return {state:"unavailable"};
 if(options.onToken){
  if(!r.headers.get("content-type")?.startsWith("text/event-stream"))return {state:"unavailable"};
  const text=await readLocalStream(r.body,options.onToken,options.requireStop===true);
  if(options.signal?.aborted)return {state:"cancelled"};
  return text?.trim()?{state:"ready",text}:{state:"unavailable"};
 }
 const reader=r.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();return {state:"unavailable"}}chunks.push(value);}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const result=JSON.parse(new TextDecoder().decode(bytes)) as {choices?:{finish_reason?:string;message?:{content?:unknown}}[]};
 if(options.requireStop&&result.choices?.[0]?.finish_reason!=="stop")return {state:"unavailable"};
 const text=result.choices?.[0]?.message?.content;
 return typeof text==="string"&&text.trim()&&text.length<=16000?{state:"ready",text}:{state:"unavailable"};
 }catch{return {state:options.signal?.aborted?"cancelled":"unavailable"}}
}
