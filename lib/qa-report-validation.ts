export const qaRunId=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(x);
export const qaWorkerId=(x:unknown):x is string=>typeof x==="string"&&/^qa-(0[1-9]|[1-5][0-9])$/.test(x);
export const qaDigest=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const n=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<=59?x:0;
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const statuses=new Set(["authenticated","blocked","smoke-pass","smoke-fail","public-surface-only","auth-required","partial-pass","failed"]);
export function sanitizeQaReport(input:unknown){
 const r=obj(input);if(r.synthetic!==true||!qaRunId(r.runId)||!Array.isArray(r.workers)||r.workers.length>59||!Array.isArray(r.decisions)||r.decisions.length>59)return null;
 const workers=r.workers.map(obj),decisions=r.decisions.map(obj);
 if(workers.some(w=>!qaWorkerId(w.testerId))||new Set(workers.map(w=>w.testerId)).size!==workers.length||decisions.some(d=>!qaWorkerId(d.testerId)||!qaDigest(d.digest)||!["YES","NO"].includes(String(d.decision)))||new Set(decisions.map(d=>d.testerId)).size!==decisions.length)return null;
 return {runId:r.runId,synthetic:true,authenticated:n(r.authenticated),authAttempted:n(r.authAttempted),reviewed:n(r.reviewed),approved:n(r.approved),workers:workers.map(w=>({testerId:w.testerId,status:statuses.has(String(w.status))?String(w.status):"unknown",recordingComplete:w.recordingComplete===true,challengeDetected:w.challengeDetected===true,challengeFalsePositive:w.challengeFalsePositive===true})),decisions:decisions.map(d=>({testerId:d.testerId,decision:d.decision,digest:d.digest})),imageLimitStatus:statuses.has(String(r.imageLimitStatus))?String(r.imageLimitStatus):"unknown",cleanupComplete:r.cleanupComplete===true};
}
