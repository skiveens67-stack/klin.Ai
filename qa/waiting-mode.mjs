// In-memory fixture-only capacity exercise. This is NOT a production load test.
// No HTTP requests, real accounts, paid AI generation, or persistent clone records.
import {writeFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {WORKERS,MAX_CLONES_PER_WORKER,MAX_VIRTUAL_USERS,cloneId,peerMessages} from "./worker-metadata.mjs";
const env=process.env;
if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.KLIN_QA_APP_URL!=="http://127.0.0.1:3000"||env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321")throw Error("Isolated QA only");
const runId=env.KLIN_QA_RUN_ID,cycle=Number(env.KLIN_QA_CYCLE);
if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(runId??"")||!Number.isSafeInteger(cycle)||cycle<0)throw Error("Guarded run required");
const prompts=[
 {prompt:"What is 12 plus 8?",expected:"20"},
 {prompt:"Translate hello to Spanish.",expected:"Hola"},
 {prompt:"Name a primary color.",expected:"Blue"},
 {prompt:"Summarize: a rabbit eats hay.",expected:"A rabbit eats hay."},
 {prompt:"Write a short greeting.",expected:"Hello!"}
];
// Fixed responses deliberately exercise the fixture machinery, not Klin's language model.
async function fixtureChat(p){return p.expected}
const inbox=new Map(),messages=peerMessages(cycle);
for(const m of messages){const list=inbox.get(m.to)??[];list.push(m);inbox.set(m.to,list)}
const peers=Array.from(inbox.values()).reduce((n,list)=>n+list.length,0);
inbox.clear();
const stages=[WORKERS,500,5000,50000,MAX_VIRTUAL_USERS],results=[];
for(const virtualUsers of stages){
 const start=performance.now();let completed=0,failures=0,peakInFlight=0,active=0;
 // Sequential batches of at most 100 fixture operations. Never create an auth account.
 for(let offset=0;offset<virtualUsers;offset+=100){
  const count=Math.min(100,virtualUsers-offset);
  await Promise.all(Array.from({length:count},async(_,i)=>{
   const n=offset+i,worker=n%WORKERS+1,clone=Math.floor(n/WORKERS)+1;
   const identity=cloneId(worker,clone),prompt=prompts[n%prompts.length];
   active++;peakInFlight=Math.max(peakInFlight,active);
   try{const answer=await fixtureChat(prompt);if(identity&&answer===prompt.expected)completed++;else failures++}
   catch{failures++}finally{active--}
  }));
 }
 results.push({virtualUsers,completed,failures,peakInFlight,elapsedMs:Math.round(performance.now()-start),scope:"in-memory mock, not Klin capacity"});
}
await writeFile("qa-artifacts/"+runId+"/waiting-mode.json",JSON.stringify({runId,cycle,synthetic:true,scope:"mock-chat and virtual-user bookkeeping only",liveRequests:0,authAccountsCreated:0,persistentClones:0,maxClonesPerWorker:MAX_CLONES_PER_WORKER,peerMessagesDelivered:peers,stages:results,capacityConclusion:"unknown; isolated real application load measurements required"},null,2),{mode:0o600});
console.log(JSON.stringify({status:"fixture-exercise-completed",runId,liveRequests:0,virtualUserCeiling:MAX_VIRTUAL_USERS}));
