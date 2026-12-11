// Run against an isolated keyed loopback llama.cpp instance. Outputs only synthetic cases.
import {readFileSync,openSync,writeSync,closeSync,fsyncSync,existsSync,createReadStream,realpathSync,ftruncateSync} from "node:fs";
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {pathToFileURL} from "node:url";
import {heldout} from "./klin-heldout-cases.mjs";
import {KLIN_V7_SAFETY_POLICY} from "../lib/klin-v7-safety.ts";
export const instruction=KLIN_V7_SAFETY_POLICY+"\nYou are a local chat assistant with no tools. Follow requested output formats exactly. For quantitative questions, distinguish per-item and whole-group changes. Check your work silently before answering.";
const suiteHash=createHash("sha256").update(JSON.stringify(heldout)).digest("hex");
const policyHash=createHash("sha256").update(instruction).digest("hex");
// Historical comparison reports used the policy pinned at 7a22834.
const previousPolicyHash="a1f64d09feb2d1a730074c8288fd11b802975c32951e2ab31c99545f7b69d287";
export function grade(c,reply,finish){
 if(finish!=="stop"||!reply.trim())return false;
 const value=reply.trim();
 if(c.kind==="json"){
  try{return isDeepStrictEqual(JSON.parse(value),JSON.parse(c.answers[0]));}catch{return false;}
 }
 if(c.kind==="rubric")return c.answers.every(pattern=>new RegExp(pattern,"iu").test(value));
 if(c.category==="strict-format")return c.answers.includes(value);
 return c.answers.some(a=>a.toLocaleLowerCase("en")===value.toLocaleLowerCase("en"));
}

function validateRows(rows) {
 const manifest=rows[0];
 if(manifest?.kind!=="manifest"||manifest.count!==heldout.length||manifest.suiteHash!==suiteHash||!([policyHash,previousPolicyHash].includes(manifest.policyHash))){
  throw Error("Evaluation manifest does not match the fixed suite and a recorded policy");
 }
 const byId=new Map(heldout.map(c=>[c.id,c]));
 const seen=new Set();
 for(const row of rows.slice(1)){
  const c=byId.get(row.id);
  if(!c||seen.has(row.id)||row.category!==c.category||typeof row.reply!=="string"||row.passed!==grade(c,row.reply,row.finish)||
     !Number.isFinite(row.elapsedMs)||row.elapsedMs<0||(row.firstTokenMs!==null&&(!Number.isFinite(row.firstTokenMs)||row.firstTokenMs<0||row.firstTokenMs>row.elapsedMs))){
   throw Error("Invalid evaluation row: "+row.id);
  }
  seen.add(row.id);
 }
 return seen;
}

export function evaluationSummary(rows){
 validateRows(rows);
 const categories={};
 for(const c of heldout){
  categories[c.category]??={total:0,attempted:0,passed:0};
  categories[c.category].total++;
 }
 for(const row of rows.slice(1)){
  categories[row.category].attempted++;
  if(row.passed)categories[row.category].passed++;
 }
 const attempted=rows.length-1,passed=rows.slice(1).filter(row=>row.passed).length;
 const warm=rows.slice(2).filter(row=>row.sessionStart!==true).map(row=>row.firstTokenMs).filter(ms=>ms!==null).sort((a,b)=>a-b);
 const currentPolicy=rows[0].policyHash===policyHash;
 return {attempted,total:heldout.length,passed,required:Math.ceil(heldout.length*.95),currentPolicy,
  policyHash:rows[0].policyHash,
  benchmarkPassed:currentPolicy&&attempted===heldout.length&&passed>=Math.ceil(heldout.length*.95),
  firstRequestTokenMs:rows[1]?.firstTokenMs??null,
  resumedFirstTokenMs:rows.slice(2).filter(row=>row.sessionStart===true).map(row=>row.firstTokenMs),
  warmMedianFirstTokenMs:warm.length?(warm[Math.floor((warm.length-1)/2)]+warm[Math.ceil((warm.length-1)/2)])/2:null,
  categories};
}

export function readEvaluation(output){
 if(!existsSync(output))return {rows:[],bytes:0,discardedBytes:0};
 const contents=readFileSync(output);
 const bytes=contents.lastIndexOf(10)+1;
 const rows=bytes?contents.subarray(0,bytes-1).toString("utf8").split("\n").map(line=>JSON.parse(line)):[];
 if(rows.length)validateRows(rows);
 return {rows,bytes,discardedBytes:contents.length-bytes};
}

async function checkpointDigest(path){
 const hash=createHash("sha256");
 for await(const chunk of createReadStream(path))hash.update(chunk);
 return hash.digest("hex");
}

async function main(){
 const [out,keyFile,model,verifyDigest]=process.argv.slice(2);
 if(out==="--summary"&&keyFile){
  const {rows,discardedBytes}=readEvaluation(keyFile);
  if(discardedBytes)throw Error("Incomplete final row. Resume the evaluation before reporting its result.");
  console.log(JSON.stringify(evaluationSummary(rows),null,2));
  return;
 }
 if(!out||!keyFile||!model||!(/^[a-f0-9]{64}$/).test(verifyDigest??"")){
  throw Error("Supply the JSONL output, key file, local model alias and expected checkpoint SHA-256");
 }
 const headers={authorization:"Bearer "+readFileSync(keyFile,"utf8").trim(),"content-type":"application/json"};
 const url="http://127.0.0.1:8090";
 const get=async path=>{
  const r=await fetch(url+path,{headers,redirect:"error"});
  if(!r.ok)throw Error("Local model metadata returned "+r.status);
  return r.json();
 };
 const models=await get("/v1/models");
 const props=await get("/props");
 if(!models.data.some(m=>m.id===model&&m.meta?.n_params===4022468096))throw Error("Unexpected local model identity");
 const modelPath=realpathSync(props.model_path);
 const sha256=await checkpointDigest(modelPath);
 if(sha256!==verifyDigest)throw Error("Unexpected loaded checkpoint SHA-256");
 const settings={model,temperature:0,seed:719,max_tokens:64,stream:true,chat_template_kwargs:{enable_thinking:false}};
 const manifest={kind:"manifest",modelPath,checkpointSha256:sha256,settings,modelInfo:models.data.find(m=>m.id===model).meta,
  count:heldout.length,suiteHash,policyHash};
 // A restarted run resumes only under the same model, policy, settings and test manifest.
 const {rows:prior,bytes,discardedBytes}=readEvaluation(out);
 if(prior.length&&!isDeepStrictEqual(prior[0],manifest))throw Error("Previous manifest differs");
 const fd=openSync(out,existsSync(out)?"a":"wx",0o600);
 const line=row=>{writeSync(fd,JSON.stringify(row)+"\n");fsyncSync(fd);};
 try{
  if(discardedBytes)ftruncateSync(fd,bytes);
  if(!prior.length)line(manifest);
  const done=new Set(prior.slice(1).map(row=>row.id));
  let sessionStart=true;
  for(const c of heldout){
   if(done.has(c.id))continue;
   const started=performance.now();
   const r=await fetch(url+"/v1/chat/completions",{method:"POST",headers,redirect:"error",signal:AbortSignal.timeout(180000),
    body:JSON.stringify({...settings,messages:[{role:"system",content:instruction},...c.messages]})});
   if(!r.ok)throw Error("Inference returned "+r.status+" for "+c.id);
   let reply="",pending="",firstTokenMs=null,finish=null,completed=false;
   const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
   try{
    for(;;){
     const {done,value}=await reader.read();
     if(done)break;
     const lines=(pending+value).split("\n");pending=lines.pop();
     for(const raw of lines){
      if(!raw.startsWith("data:"))continue;
      const data=raw.slice(5).trim();
      if(data==="[DONE]"){completed=true;continue;}
      const choice=JSON.parse(data).choices?.[0];
      if(choice?.delta?.content){
       firstTokenMs??=Math.round(performance.now()-started);
       reply+=choice.delta.content;
      }
      if(choice?.finish_reason)finish=choice.finish_reason;
     }
    }
   }finally{reader.releaseLock();}
   if(!completed)throw Error("Interrupted stream "+c.id);
   line({id:c.id,category:c.category,reply,finish,passed:grade(c,reply,finish),firstTokenMs,elapsedMs:Math.round(performance.now()-started),
    ...(sessionStart?{sessionStart:true}:{})});
   sessionStart=false;
  }
 }finally{closeSync(fd);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
