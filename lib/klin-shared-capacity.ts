// Preview-only shared provider admission. No messages, user IDs or provider credentials stored.
export const ACQUIRE_PROVIDER_LEASE = `
local t=redis.call('TIME')
local now=tonumber(t[1])*1000+math.floor(tonumber(t[2])/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now)
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[1]) then return 0 end
local ttl=tonumber(ARGV[2])
redis.call('ZADD',KEYS[1],now+ttl,ARGV[3])
redis.call('PEXPIRE',KEYS[1],ttl+60000)
return 1
`;
type Env=Record<string,string|undefined>;
type Admission={state:"disabled"}|{state:"busy"|"unavailable"}|{state:"admitted";release:()=>Promise<void>};
export async function sharedProviderAdmission(provider:string,env:Env=process.env,fetcher:typeof fetch=fetch,makeId:()=>string=()=>crypto.randomUUID()):Promise<Admission>{
 // Never enable automatically just because Redis credentials exist.
 if(env.KLIN_SHARED_CAPACITY_ENABLED!=="true"||env.VERCEL_ENV!=="preview")return {state:"disabled"};
 if(!/^[a-z0-9-]{1,60}$/.test(provider))return {state:"unavailable"};
 const limit=Number(env["KLIN_SHARED_LIMIT_"+provider.toUpperCase().replace(/-/g,"_")]);
 if(!Number.isSafeInteger(limit)||limit<1||limit>100000)return {state:"unavailable"};
 const token=env.UPSTASH_REDIS_REST_TOKEN?.trim();let url:URL;
 try{url=new URL(env.UPSTASH_REDIS_REST_URL??"");if(url.protocol!=="https:"||!url.hostname.endsWith(".upstash.io")||url.username||url.password||url.port||url.pathname!=="/"||url.search||url.hash||!token)return {state:"unavailable"};}catch{return {state:"unavailable"};}
 const key="klin:capacity:preview:v1:"+provider,lease=makeId();
 if(!/^[0-9a-f-]{36}$/i.test(lease))return {state:"unavailable"};
 async function command(args:(string|number)[]){
  const r=await fetcher(url.href,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(args),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(2000)});
  if(!r.ok)throw Error("Capacity unavailable");const body=await r.json();if(!body||typeof body!=="object"||"error" in body)throw Error("Capacity unavailable");return body.result;
 }
 try{
  const result=await command(["EVAL",ACQUIRE_PROVIDER_LEASE,1,key,limit,90000,lease]);
  if(result===0)return {state:"busy"};
  if(result!==1)return {state:"unavailable"};
  let released=false;
  return {state:"admitted",release:async()=>{if(released)return;released=true;try{await command(["ZREM",key,lease]);}catch{/* Lease expires; never retry uncertain releases. */}}};
 }catch{return {state:"unavailable"};}
}
