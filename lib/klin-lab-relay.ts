// One ephemeral owner-only inference slot per deployment. No database tables or provider fallback.
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID,timingSafeEqual} from "node:crypto";
import {validLabMemories,type LabMemory} from "./klin-lab-memory.ts";
export const expectedModel={name:"klin-qwen3-4b-norm",parameters:4022468096,
 checkpoint:"f8e6abcd047ac7d3cc3f70487b93f999c1d5dec9f90e6ed3001e0ab2b547828b"};
export type Turn={role:"user"|"assistant";content:string};
export function validTurns(value:unknown):value is Turn[]{
 return Array.isArray(value)&&value.length>0&&value.length<=13&&value.length%2===1&&
  value.every((m,i)=>m?.role===(i%2?"assistant":"user")&&typeof m.content==="string"&&m.content.trim()&&m.content.length<=3000)&&
  value.reduce((n,m)=>n+m.content.length,0)<=9000;
}
export function labEnabled(){
 return process.env.VERCEL_ENV==="preview"&&/^[a-f0-9]{64}$/.test(process.env.KLIN_LAB_SECRET??"");
}
export function workerAuthorized(header:string|null){
 if(!labEnabled()||!header?.startsWith("Bearer "))return false;
 const a=Buffer.from(header.slice(7)),b=Buffer.from(process.env.KLIN_LAB_SECRET!);
 return a.length===b.length&&timingSafeEqual(a,b);
}
const encryptionKey=()=>createHash("sha256").update("klin-owner-lab-v1/"+process.env.KLIN_LAB_SECRET).digest();
function seal(value:unknown){
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",encryptionKey(),iv);
 const body=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64");
}
function open(value:string){
 const blob=Buffer.from(value,"base64"),dec=createDecipheriv("aes-256-gcm",encryptionKey(),blob.subarray(0,12));
 dec.setAuthTag(blob.subarray(12,28));
 return JSON.parse(Buffer.concat([dec.update(blob.subarray(28)),dec.final()]).toString("utf8"));
}
function key(k:string){
 const tenant=createHash("sha256").update(encryptionKey()).update(process.env.VERCEL_URL??"local").digest("hex").slice(0,24);
 return "klin:lab:{"+tenant+"}:"+k;
}
// Accept normal dashboard copy formats while keeping the destination restricted
// to the provider's HTTPS REST root. A Redis TCP URL is not an HTTP endpoint.
function redisSetting(configured:string,name:"UPSTASH_REDIS_REST_URL"|"UPSTASH_REDIS_REST_TOKEN"){
 const value=configured.trim().replace(new RegExp("^"+name+"\\s*=\\s*"),"");
 if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))return value.slice(1,-1).trim();
 return value;
}
export function redisRestEndpoint(configured:string):URL|null{
 let value=redisSetting(configured,"UPSTASH_REDIS_REST_URL");
 if(/^[a-z0-9-]+\.upstash\.io\/?$/i.test(value))value="https://"+value;
 try{
  const url=new URL(value);
  return /^https:\/\/[a-z0-9-]+\.upstash\.io\/$/.test(url.href)?url:null;
 }catch{return null;}
}

export function redisRestToken(configured:string){
 const value=redisSetting(configured,"UPSTASH_REDIS_REST_TOKEN").replace(/^Bearer +/i,"");
 return /^[A-Za-z0-9+/._~=-]{16,2048}$/.test(value)?value:null;
}

async function command(...args:(string|number)[]){
 if(!labEnabled())throw Error("Disabled");
 const configured=process.env.UPSTASH_REDIS_REST_URL?.trim();
 if(!configured)throw Error("missing-url");
 const url=redisRestEndpoint(configured);
 if(!url)throw Error("malformed-url");
 const token=redisRestToken(process.env.UPSTASH_REDIS_REST_TOKEN??"");
 if(!token)throw Error("malformed-token");
 const r=await fetch(url,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
  body:JSON.stringify(args),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)}).catch(e=>{
  if(e?.name==="TimeoutError")throw Error("redis-timeout");
  throw Error("redis-network");
 });
 if(!r.ok)throw Error("redis-http-"+r.status);
 const data=await r.json();
 if(data.error){
  const reason=["quota","limit","disabled","readonly","crossslot","script","auth","permission"].find(s=>String(data.error).toLowerCase().includes(s));
  throw Error("redis-"+(reason??"command"));
 }
 return data.result;
}
export const probeTurns:Turn[]=[{role:"user",content:"Four shelves hold seven books each. Three books are removed from the whole collection and six are added to the whole collection. How many books are there now? Reply with the number only."}];
export async function submitJob(messages:Turn[],memories:LabMemory[]=[]){
 if(!validTurns(messages)||!validLabMemories(memories))throw Error("Invalid messages");
 const id=randomUUID(),expires=Date.now()+175000;
 const result=await command("EVAL",`
 if redis.call('EXISTS',KEYS[1])==0 then return -1 end
 if not redis.call('SET',KEYS[2],ARGV[1],'NX','EX',180) then return 0 end
 redis.call('SET',KEYS[3],ARGV[2],'EX',175)
 redis.call('SET',KEYS[4],ARGV[3],'EX',185)
 return 1`,4,key("online"),key("active"),key("pending"),key(id),id,seal({id,messages,memories,expires}),seal({state:"queued"}));
 return result===1?{state:"queued",id}:result===0?{state:"busy"}:{state:"offline"};
}
export async function takeJob(){
 const job=await command("EVAL",`redis.call('SET',KEYS[1],'yes','EX',55)
 local job=redis.call('GET',KEYS[2])
 redis.call('DEL',KEYS[2])
 return job`,2,key("online"),key("pending"));
 return job?open(job):null;
}
export const online=async()=>!!await command("EXISTS",key("online"));
export const validId=(id:unknown):id is string=>typeof id==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
export async function readJob(id:string){
 const data=await command("GET",key(id));return data?open(data):{state:"expired"};
}
export async function updateJob(id:string,state:"working"|"ready"|"cancelled"|"failed",text:string,firstTokenMs:number|null,elapsedMs:number){
 const done=state!=="working";
 return !!await command("EVAL",`
 if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
 redis.call('SET',KEYS[2],ARGV[2],'EX',180)
 if ARGV[3]=='1' then redis.call('DEL',KEYS[1],KEYS[3])
 else redis.call('SET',KEYS[4],'yes','EX',55) end
 return 1`,4,key("active"),key(id),key("pending"),key("online"),id,seal({state,text,firstTokenMs,elapsedMs}),done?"1":"0");
}
