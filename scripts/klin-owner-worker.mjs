// Dedicated outbound worker. No public inference listener or external model provider.
import {createHash} from "node:crypto";
import {createReadStream,readFileSync,realpathSync} from "node:fs";
import {setTimeout as pause} from "node:timers/promises";
import {askLocalBrain,localBrainConfig} from "../lib/klin-local-brain.ts";
import {previewSystem,fitPreviewContext} from "../lib/klin-preview-profiles.ts";
import {expectedModel,validTurns} from "../lib/klin-lab-relay.ts";
const origin=new URL(process.env.KLIN_LAB_DEPLOYMENT);
if(origin.protocol!=="https:"||!origin.host.endsWith(".vercel.app")||origin.href!==origin.origin+"/")throw Error("Expected an HTTPS Vercel deployment origin");
const secret=readFileSync(process.env.KLIN_LAB_KEY_FILE,"utf8").trim();
const cookie=process.env.KLIN_LAB_COOKIE_FILE?readFileSync(process.env.KLIN_LAB_COOKIE_FILE,"utf8").trim():"";
const server=localBrainConfig();
if(!server||server.model!==expectedModel.name)throw Error("Configure the expected keyed local model");
const base=new URL(server.endpoint).origin;
async function local(path,body,signal){
 const r=await fetch(base+path,{method:body?"POST":"GET",headers:{authorization:"Bearer "+server.key,"content-type":"application/json"},body:body?JSON.stringify(body):undefined,redirect:"error",signal:signal??AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("Local runtime unavailable");
 return r.json();
}
const props=await local("/props"),modelFile=realpathSync(process.env.KLIN_LAB_MODEL_FILE);
if(realpathSync(props.model_path)!==modelFile)throw Error("Wrong active checkpoint");
const digest=createHash("sha256");
for await(const chunk of createReadStream(modelFile))digest.update(chunk);
if(digest.digest("hex")!==expectedModel.checkpoint)throw Error("Invalid checkpoint digest");
async function checkIdentity(){
 const models=await local("/v1/models");
 if(!models.data.some(m=>m.id===server.model&&m.meta?.n_params===expectedModel.parameters))throw Error("Local model mismatch");
}
await checkIdentity();
async function relay(body){
 const r=await fetch(origin.origin+"/api/brain/lab/worker",{method:"POST",headers:{authorization:"Bearer "+secret,"content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("Relay HTTP "+r.status);
 return r.json();
}
async function answer(job){
 if(!validTurns(job.messages)||!Number.isFinite(job.expires))throw Error("Invalid relay job");
 const controller=new AbortController();
 const deadline=AbortSignal.timeout(Math.max(1,Math.min(160000,job.expires-Date.now())));
 const signal=AbortSignal.any([deadline,controller.signal]);
 const start=performance.now();
 let text="",firstTokenMs=null;
 const update=async state=>relay({action:"update",id:job.id,state,text,firstTokenMs,elapsedMs:Math.round(performance.now()-start)});
 if(!(await update("working")).accepted)return;
 const progress=(async()=>{
  while(!signal.aborted){
   try{await pause(2000,undefined,{signal});}catch{return;}
   try{if(!(await update("working")).accepted)controller.abort();}
   catch{controller.abort();}
  }
 })();
 let state="failed";
 try{
  const system=previewSystem("Answer the user directly. Check calculations and preserve requested casing and punctuation.");
  const messages=await fitPreviewContext(system,job.messages.slice(0,-1),job.messages.at(-1).content,3650,async m=>{
   const {prompt}=await local("/apply-template",{messages:m,chat_template_kwargs:{enable_thinking:false}},signal);
   return (await local("/tokenize",{content:prompt,parse_special:true},signal)).tokens.length;
  });
  if(messages){
   const result=await askLocalBrain(messages,{signal,maxTokens:320,greedy:true,onToken:token=>{
    firstTokenMs??=Math.round(performance.now()-start);text+=token;
   }});
   if(result.state==="ready")state="ready";
  }
 }finally{
  controller.abort();await progress;
  if(state!=="ready")text="";
  await update(state);
 }
}
const duration=Number(process.env.KLIN_LAB_SESSION_HOURS??6);
if(!Number.isFinite(duration)||duration<=0||duration>72)throw Error("Invalid worker session length");
const until=Date.now()+duration*3600000;
let errors=0;
while(Date.now()<until){
 try{
  await checkIdentity();
  const {job}=await relay({action:"poll",model:server.model,checkpoint:expectedModel.checkpoint,parameters:expectedModel.parameters});
  if(job)await answer(job);
  errors=0;await pause(job?200:8000);
 }catch(e){
  console.error("Worker paused:",String(e.message).slice(0,75));
  if(++errors>=6)break;
  await pause(Math.min(60000,3000*2**errors));
 }
}
