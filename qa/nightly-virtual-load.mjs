// OFFLINE ONLY. Synthetic arithmetic; no HTTP, actual logins, hosted services or model providers.
import {performance} from "node:perf_hooks";
import {writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {TARGETS,PROTOCOLS,LIMITS,classify,nextProjectionTarget,liveReadiness} from "./capacity-protocols.mjs";
export const WORKERS=59,PER_WORKER=51000,TOTAL=WORKERS*PER_WORKER,STEP=50000,SECONDS=300,INTERVAL=4;
export async function simulate({paced=false,onSample}={}){
 const model={queueLimit:2000,servicePerSecond:1200,assumedRequestsPerUserPerSecond:0.01};
 const counts=new Uint32Array(WORKERS),samples=[];
 let active=0,created=0,expired=0,queue=0,peak=0,accepted=0,rejected=0,served=0,firstRejection=null,criticalStop=null,criticalStreak=0;
 const begin=performance.now();
 for(let second=0;second<=SECONDS;second++){
  if(paced&&second>0)await sleep(Math.max(0,begin+second*1000-performance.now()));
  let added=0;
  if(second>0&&second<SECONDS&&second%INTERVAL===0&&created<TOTAL&&!criticalStop){
   added=Math.min(STEP,TOTAL-created);
   for(let i=0;i<added;i++)counts[(created+i)%WORKERS]++;
   created+=added;active+=added;
  }
  if(second===SECONDS){expired+=active;active=0;}
  // Model customer-like requests only, never create actual sessions.
  const requests=Math.floor(active*model.assumedRequestsPerUserPerSecond);
  const admitted=Math.min(requests,model.queueLimit-queue),denied=requests-admitted;
  queue+=admitted;peak=Math.max(peak,queue);accepted+=admitted;rejected+=denied;
  if(denied>0&&firstRejection===null)firstRejection={second,activeVirtualUsers:active};
  const health=classify({requests,rejected:denied,queue,queueLimit:model.queueLimit});
  const completed=Math.min(queue,model.servicePerSecond);queue-=completed;served+=completed;
  criticalStreak=health.level>=3?criticalStreak+1:0;
  if(!criticalStop&&(health.level===4||criticalStreak>=LIMITS.consecutiveCriticalSamples)){
   criticalStop={second,activeVirtualUsers:active,reason:health.reason};
   // Stop the virtual load and hold the rest of the five minutes for recovery monitoring.
   expired+=active;active=0;
  }
  samples.push({second,added,activeVirtualUsers:active,created,expired,modelRequests:requests,modelAdmitted:admitted,modelRejected:denied,modelServed:completed,modelQueue:queue,level:health.level});
  if(onSample)await onSample({...samples.at(-1),servedTotal:served,rejectedTotal:rejected,criticalStop:criticalStop!==null});
 }
 const valid=created<=TOTAL&&Array.from(counts).reduce((a,b)=>a+b,0)===created&&expired===created&&active===0&&served===accepted&&peak<=model.queueLimit&&queue===0&&samples.every(s=>s.added<=STEP);
 const report={scope:"offline hypothetical queue model; not actual Klin capacity",target:TOTAL,virtualUsers:created,peakVirtualUsers:created,workers:WORKERS,perWorkerTarget:PER_WORKER,step:STEP,intervalSeconds:INTERVAL,scenarioSeconds:SECONDS,paced,networkRequests:0,authAccountsCreated:0,paidProviderCalls:0,model,firstRejection,criticalStop,modelAdmitted:accepted,modelRejected:rejected,modelServed:served,modelPeakQueue:peak,modelRecovered:queue===0,expiredVirtualUsers:expired,remainingVirtualUsers:active,invariantsPassed:valid,simulationElapsedMs:Math.round(performance.now()-begin),actualKlinProtocolsVerified:false,actualKlinCapacity:"unknown",protocols:PROTOCOLS,liveReadiness:liveReadiness(),samples};
 report.nextProjectionTarget=nextProjectionTarget(report);
 report.projectionTargets=TARGETS;
 report.escalationStatus=report.nextProjectionTarget===null?"held: prior stage not healthy or ceiling reached":"eligible for separate offline projection only";
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await simulate({paced:process.argv.includes("--paced")});
 writeFileSync(join(tmpdir(),"klin-nightly-virtual-load.json"),JSON.stringify(report,null,2),{mode:0o600});
 const {samples,...summary}=report;console.log("KLIN_VIRTUAL_LOAD_SUMMARY="+JSON.stringify(summary));
 if(!report.invariantsPassed)process.exitCode=1;
}
