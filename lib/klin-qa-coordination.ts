// Synthetic run coordinator only; never starts accounts or live load.
const MINUTE=60000;
const id=(s:unknown)=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const time=(n:number)=>Number.isSafeInteger(n)&&n>=0;
type Report={worker:string;recordingSha256:string;summary:string;finishedAt:number};
export function createQACoordination(workers:readonly string[],clock=Date.now){
 if(!Array.isArray(workers)||workers.length<1||workers.length>59||!workers.every(id)||new Set(workers).size!==workers.length)throw Error("Invalid worker roster");
 const roster=new Set(workers),reports=new Map<string,Report>(),decisions=new Map<string,"approve"|"reject"|"needs-detail">();let started:number|null=null,finished:number|null=null,review:{worker:string;start:number}|null=null;
 const now=()=>{const n=clock();if(!time(n)||n>Number.MAX_SAFE_INTEGER-300*MINUTE)throw Error("Invalid clock");return n;};
 return {
  start(){const t=now();if(started!==null&&(finished===null||t<Math.max(started+300*MINUTE,finished+80*MINUTE)))return false;reports.clear();decisions.clear();review=null;started=t;finished=null;return true;},
  submit(r:Report){const t=now();if(started===null||finished!==null||!r||!roster.has(r.worker)||reports.has(r.worker)||!(/^[a-f0-9]{64}$/.test(r.recordingSha256))||typeof r.summary!=="string"||r.summary.trim().length<10||r.summary.length>4000||!time(r.finishedAt)||r.finishedAt<started||r.finishedAt>t)return false;reports.set(r.worker,{...r});return true;},
  beginReview(worker:string){const t=now();if(finished!==null||review||!reports.has(worker)||decisions.has(worker))return false;review={worker,start:t};return true;},
  decide(worker:string,outcome:"approve"|"reject"|"needs-detail"){if(finished!==null||!review||review.worker!==worker||now()-review.start<5*MINUTE||!["approve","reject","needs-detail"].includes(outcome))return false;decisions.set(worker,outcome);review=null;return true;},
  finish(){if(started===null||finished!==null||review||decisions.size!==roster.size)return false;finished=now();return true;},
  status(){return {expected:roster.size,reports:reports.size,reviewed:decisions.size,started,finished,nextEligibleAt:started===null?0:finished===null?null:Math.max(started+300*MINUTE,finished+80*MINUTE),live:false};}
 };
}
// A hash declaration is not evidence of a recording: validate file bytes and provenance in the real runner.
