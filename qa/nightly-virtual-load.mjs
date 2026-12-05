// Offline virtual workload model. No HTTP, real account creation, or hosted services.
// This is a model of hypothetical queue policies, NOT a benchmark of Klin.
import {performance} from "node:perf_hooks";
import {writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
export const WORKERS=59,PER_WORKER=51000,TOTAL=WORKERS*PER_WORKER;
export function simulate(){
 const model={queueLimit:2000,servicePerTick:1200};
 const phases=[["warmup",50000,500],["ramp",250000,1500],["surge",2659000,10000],["recovery",50000,500]];
 const counts=new Uint32Array(WORKERS),results=[];
 let serial=0,queue=0,peak=0,accepted=0,rejected=0,served=0;
 const begin=performance.now();
 for(const [name,volume,perTick] of phases){
  let a=0,r=0,s=0,p=queue;
  for(let offset=0;offset<volume;offset+=perTick){
   const arrivals=Math.min(perTick,volume-offset);
   for(let i=0;i<arrivals;i++){
    counts[serial++%WORKERS]++;
    if(queue<model.queueLimit){queue++;a++;p=Math.max(p,queue);}
    else r++;
   }
   const done=Math.min(queue,model.servicePerTick);queue-=done;s+=done;
  }
  accepted+=a;rejected+=r;served+=s;peak=Math.max(peak,p);
  results.push({name,virtualArrivals:volume,modelAdmitted:a,modelRejected:r,modelServed:s,modelPeakQueue:p,modelEndQueue:queue});
 }
 const drainTicks=Math.ceil(queue/model.servicePerTick);served+=queue;queue=0;
 const valid=serial===TOTAL&&counts.every(n=>n===PER_WORKER)&&accepted+rejected===TOTAL&&served===accepted&&peak<=model.queueLimit&&queue===0;
 return {scope:"offline hypothetical queue model; not actual Klin capacity",virtualUsers:serial,workers:WORKERS,perWorker:PER_WORKER,networkRequests:0,authAccountsCreated:0,paidProviderCalls:0,model,phases:results,modelAdmitted:accepted,modelRejected:rejected,modelServed:served,modelPeakQueue:peak,modelDrainTicks:drainTicks,modelRecovered:queue===0,invariantsPassed:valid,simulationElapsedMs:Math.round(performance.now()-begin),actualKlinProtocolsVerified:false,actualKlinCapacity:"unknown"};
}
const report=simulate();
const path=join(tmpdir(),"klin-nightly-virtual-load.json");
writeFileSync(path,JSON.stringify(report,null,2),{mode:0o600});
console.log("KLIN_VIRTUAL_LOAD_SUMMARY="+JSON.stringify(report));
if(!report.invariantsPassed)process.exitCode=1;
