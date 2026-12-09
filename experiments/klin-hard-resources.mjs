// Isolated process-local foundation, not a distributed scheduler or trainer.
import {createHash} from "node:crypto";
const idOk=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
const safe=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function createHardAdmission({slots,queueLimit,clock=Date.now}){
 if(!safe(slots,1,32)||!safe(queueLimit,1,1000)||typeof clock!=="function")throw Error("Invalid limits");
 const queue=[],active=new Map(),known=new Set();let next=0;
 function now(){const n=clock();if(!safe(n,0,Number.MAX_SAFE_INTEGER-3600000))throw Error("Invalid clock");return n;}
 function expire(){const t=now();for(const lease of active.values())if(t>=lease.expiresAt)lease.expired=true;}
 return {
  submit(id){if(!idOk(id)||known.has(id)||queue.length>=queueLimit)return false;known.add(id);queue.push(id);return true;},
  acquire(ttlMs=30000){
   if(!safe(ttlMs,100,3600000))throw Error("Invalid lease");
   expire();if(active.size>=slots||!queue.length)return null;
   const id=queue.shift(),lease={id,token:++next,expiresAt:now()+ttlMs,expired:false};
   active.set(id,lease);return {...lease};
  },
  renew(id,token,ttlMs=30000){expire();const l=active.get(id);if(!l||l.token!==token||l.expired||!safe(ttlMs,100,3600000))return false;l.expiresAt=now()+ttlMs;return true;},
  // Expired jobs keep their slot until the trusted supervisor confirms termination.
  release(id,token){const l=active.get(id);if(!l||l.token!==token)return false;active.delete(id);known.delete(id);return true;},
  cancelQueued(id){const i=queue.indexOf(id);if(i<0)return false;queue.splice(i,1);known.delete(id);return true;},
  state(){expire();return {slots,active:active.size,queued:queue.length,expired:[...active.values()].filter(x=>x.expired).length,scope:"process-local"};}
 };
}
const digest=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
export function verifyCheckpointBytes(bytes,expected){
 return bytes instanceof Uint8Array&&bytes.length>0&&digest(expected)&&createHash("sha256").update(bytes).digest("hex")===expected;
}
// Report counters remain declarations until reconciled with trusted trainer telemetry.
export function summarizeTrainingIntervals(reports){
 if(!Array.isArray(reports)||reports.length>10000)throw Error("Invalid reports");
 const runs=new Set(),checkpoints=new Set(),lineages=new Map();let total=0,durationMs=0;
 for(const r of reports){
  if(!r||!idOk(r.runId)||runs.has(r.runId)||!idOk(r.lineage)||!digest(r.parent)||!digest(r.checkpoint)||checkpoints.has(r.checkpoint)||r.parent===r.checkpoint||!safe(r.startTokens,0,Number.MAX_SAFE_INTEGER)||!safe(r.endTokens,r.startTokens+1,Number.MAX_SAFE_INTEGER)||!safe(r.elapsedMs,1,3300000)||!safe(r.trainableParameters,1,Number.MAX_SAFE_INTEGER)||!safe(r.totalParameters,r.trainableParameters,Number.MAX_SAFE_INTEGER))throw Error("Invalid interval");
  runs.add(r.runId);checkpoints.add(r.checkpoint);const last=lineages.get(r.lineage);
  if(last&&(last.endTokens!==r.startTokens||last.checkpoint!==r.parent||last.totalParameters!==r.totalParameters))throw Error("Noncontiguous training lineage");
  total+=r.endTokens-r.startTokens;durationMs+=r.elapsedMs;
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(durationMs))throw Error("Counter overflow");
  lineages.set(r.lineage,{...r});
 }
 return {reportedTokenPresentations:total,reportedTrainingMs:durationMs,runs:runs.size,lineages:lineages.size,telemetryVerified:false,newParametersVerified:false};
}
