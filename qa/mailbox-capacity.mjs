// Real concurrent authenticated HTTP operations against the disposable local QA mailbox.
// Does NOT measure customer AI chat, Gemini throughput, or hosted capacity.
export const STAGES=Object.freeze([1,5,15,30,59]);
export function summarizeStage(samples,elapsedMs){
 const sorted=samples.map(s=>s.ms).sort((a,b)=>a-b);
 const percentile=p=>sorted.length?Math.round(sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]):null;
 const good=samples.filter(s=>s.ok).length;
 return {users:samples.length,successful:good,failed:samples.length-good,elapsedMs:Math.round(elapsedMs),p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),successfulWorkflowsPerSecond:elapsedMs>0?Math.round(good*100000/elapsedMs)/100:0};
}
export async function runMailboxCapacity({workers,seed,request,verify,now=()=>performance.now()},env=process.env){
 if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.KLIN_QA_APP_URL!=="http://127.0.0.1:3000"||env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||workers.length!==59)throw Error("Disposable 59-worker loopback scope required");
 const stages=[];let stop=null;
 for(const n of STAGES){
  const current=workers.slice(0,n),batch=await seed(current),started=now();
  const samples=await Promise.all(current.map(async w=>{
   const t=now();let ok=false;
   try{
    const id=batch.ids.get(w.label);
    if(!id)throw Error("Missing seeded test row");
    const get=await request(w.session);
    if(get.status!==200||get.data?.worker!==w.label||!get.data?.messages?.some(m=>m.id===id))throw Error("Read failed");
    if((await request(w.session,{action:"receive",id})).status!==200)throw Error("Acknowledge failed");
    if((await request(w.session,{action:"reply",id,reply:"Concurrent local ACK "+w.label})).status!==200)throw Error("Write failed");
    const check=await request(w.session);
    ok=check.status===200&&check.data?.messages?.some(m=>m.id===id&&m.reply==="Concurrent local ACK "+w.label&&!!m.replied_at)===true;
   }catch{/* Failed samples remain visible, never retried. */}
   return {ok,ms:now()-t};
  }));
  const stage=summarizeStage(samples,now()-started);
  stage.persisted=await verify(batch.id);
  stages.push(stage);console.log("QA_CONCURRENT_STAGE="+JSON.stringify(stage));
  if(stage.failed||stage.persisted!==n||stage.p95Ms>10000){stop={users:n,reason:"Failed workflow, persistence mismatch or latency threshold"};break;}
 }
 return {scope:"actual local authenticated mailbox reads/ack/reply/readback; not AI chat",stages,stop,highestPassed:stages.filter(s=>s.failed===0&&s.persisted===s.users&&s.p95Ms<=10000).at(-1)?.users??0,providerCalls:0,productionAccounts:0};
}
