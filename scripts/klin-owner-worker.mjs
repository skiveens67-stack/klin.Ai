// Dedicated outbound worker. No public inference listener or external model provider.
import {readFileSync} from "node:fs";
import {setTimeout as pause} from "node:timers/promises";
import {askLocalBrain,localBrainConfig} from "../lib/klin-local-brain.ts";
import {assertLocalIdentity,ownerLabMessages,verifyLocalCheckpoint} from "../lib/klin-lab-model.ts";
import {expectedModel,validTurns} from "../lib/klin-lab-relay.ts";
import {validLabMemories} from "../lib/klin-lab-memory.ts";
import {isNumberOnlyRequest,numberOnlyReply} from "../lib/klin-lab-answer.ts";
import {publishLabProgress} from "../lib/klin-lab-progress.ts";
const origin=new URL(process.env.KLIN_LAB_DEPLOYMENT);
if(origin.protocol!=="https:"||!origin.host.endsWith(".vercel.app")||origin.href!==origin.origin+"/")throw Error("Expected an HTTPS Vercel deployment origin");
const secret=readFileSync(process.env.KLIN_LAB_KEY_FILE,"utf8").trim();
const cookie=process.env.KLIN_LAB_COOKIE_FILE?readFileSync(process.env.KLIN_LAB_COOKIE_FILE,"utf8").trim():"";
const server=localBrainConfig();
if(!server||server.model!==expectedModel.name)throw Error("Configure the expected keyed local model");
await verifyLocalCheckpoint(server,process.env.KLIN_LAB_MODEL_FILE);
async function relay(body){
 const r=await fetch(origin.origin+"/api/brain/lab/worker",{method:"POST",headers:{authorization:"Bearer "+secret,"content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("Relay HTTP "+r.status);
 return r.json();
}
async function answer(job){
 if(!validTurns(job.messages)||!validLabMemories(job.memories??[])||!Number.isFinite(job.expires))throw Error("Invalid relay job");
 const controller=new AbortController();
 const deadline=AbortSignal.timeout(Math.max(1,Math.min(160000,job.expires-Date.now())));
 const signal=AbortSignal.any([deadline,controller.signal]);
 const start=performance.now();
 let text="",firstTokenMs=null;
 const update=async state=>relay({action:"update",id:job.id,state,text,firstTokenMs,elapsedMs:Math.round(performance.now()-start)});
 if(!(await update("working")).accepted)return;
 const {promise:firstChunk,resolve:notifyFirstChunk}=Promise.withResolvers();
 const progress=publishLabProgress({firstChunk,signal,publish:async()=>(await update("working")).accepted})
  .then(accepted=>{if(!accepted)controller.abort();},()=>controller.abort());
 let state="failed";
 try{
  const messages=await ownerLabMessages(server,job.messages,signal,job.memories??[]);
  if(messages){
   const formatNumber=isNumberOnlyRequest(job.messages.at(-1).content);
   const result=await askLocalBrain(messages,{signal,maxTokens:320,greedy:true,requireStop:formatNumber,onToken:token=>{
    firstTokenMs??=Math.round(performance.now()-start);
    if(!formatNumber){const first=text.length===0;text+=token;if(first)notifyFirstChunk();}
   }});
   if(result.state==="ready"){
    if(formatNumber)text=numberOnlyReply(result.text);
    state="ready";
   }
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
  await assertLocalIdentity(server);
  const {job}=await relay({action:"poll",model:server.model,checkpoint:expectedModel.checkpoint,parameters:expectedModel.parameters});
  if(job)await answer(job);
  errors=0;await pause(job?200:8000);
 }catch(e){
  console.error("Worker paused:",String(e.message).slice(0,75));
  if(++errors>=6)break;
  await pause(Math.min(60000,3000*2**errors));
 }
}
