// Run against an isolated keyed loopback llama.cpp instance. Outputs only synthetic cases.
import {readFileSync,openSync,writeSync,closeSync,fsyncSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {pathToFileURL} from "node:url";
import {heldout} from "./klin-heldout-cases.mjs";
import {KLIN_V7_SAFETY_POLICY} from "../lib/klin-v7-safety.ts";
export const instruction=KLIN_V7_SAFETY_POLICY+"\nYou are a local chat assistant with no tools. Follow requested output formats exactly. For quantitative questions, distinguish per-item and whole-group changes. Check your work silently before answering.";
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
async function main(){
 const [out,keyFile,model]=process.argv.slice(2);
 if(!out||!keyFile||!model)throw Error("Supply a new JSONL output path, key file and served model alias");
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
 const settings={model,temperature:0,seed:719,max_tokens:64,stream:true,chat_template_kwargs:{enable_thinking:false}};
 const manifest={kind:"manifest",modelPath:props.model_path,settings,modelInfo:models.data.find(m=>m.id===model).meta,
  count:heldout.length,suiteHash:createHash("sha256").update(JSON.stringify(heldout)).digest("hex"),
  policyHash:createHash("sha256").update(instruction).digest("hex")};
 // A restarted run resumes only under the same model, policy, settings and test manifest.
 const prior=existsSync(out)?readFileSync(out,"utf8").trimEnd().split("\n").map(line=>JSON.parse(line)):[];
 if(prior.length&&!isDeepStrictEqual(prior[0],manifest))throw Error("Previous manifest differs");
 const fd=openSync(out,prior.length?"a":"wx",0o600);
 const line=row=>{writeSync(fd,JSON.stringify(row)+"\n");fsyncSync(fd);};
 try{
  if(!prior.length)line(manifest);
  const done=new Set(prior.slice(1).map(row=>row.id));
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
   line({id:c.id,category:c.category,reply,finish,passed:grade(c,reply,finish),firstTokenMs,elapsedMs:Math.round(performance.now()-started)});
  }
 }finally{closeSync(fd);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
