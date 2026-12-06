// Closed request schema; never forward runner-provided instructions or raw browser content.
export const QA_CHECKS=["body-visible","no-overflow","no-page-errors","not-login-redirect","header-visible"] as const;
const statuses=["blocked","auth-required","public-surface-only","smoke-fail"];
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Obj:null;
export function validateQaBridgeInput(input:unknown){
 const x=obj(input);if(!x||typeof x.workerId!=="string"||! /^qa-(0[1-9]|[1-5][0-9])$/.test(x.workerId)||!(x.stage==="plan"||x.stage==="analyze"))return null;
 const stage=x.stage,workerId=x.workerId;
 if(stage==="plan")return Object.keys(x).every(k=>["workerId","stage"].includes(k))?{stage,workerId,evidence:null}:null;
 if(!Object.keys(x).every(k=>["workerId","stage","evidence"].includes(k)))return null;
 const e=obj(x.evidence);if(!e||!statuses.includes(String(e.status))||!Object.keys(e).every(k=>["status","httpStatus","pageErrors","overflow","recordingVerified","checks","fixtureDetected","fixtureDifficulty","failedChecks"].includes(k)))return null;
 const checks=obj(e.checks)??{};
 const numeric=(v:unknown,min:number,max:number)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;
 const bool=(v:unknown)=>typeof v==="boolean"?v:null;
 const evidence={status:String(e.status),httpStatus:numeric(e.httpStatus,100,599),pageErrors:numeric(e.pageErrors,0,10000),overflow:bool(e.overflow),recordingVerified:e.recordingVerified===true,checks:Object.fromEntries(QA_CHECKS.map(k=>[k,bool(checks[k])])),fixtureDetected:e.fixtureDetected===true,fixtureDifficulty:["easy","medium","hard","clean"].includes(String(e.fixtureDifficulty))?String(e.fixtureDifficulty):null,failedChecks:Array.isArray(e.failedChecks)?e.failedChecks.filter(k=>typeof k==="string"&&["header","layout","composer","save"].includes(k)).slice(0,4):[]};
 return {stage,workerId,evidence};
}
export function validateQaBridgeOutput(stage:string,input:unknown,hasBug:boolean){
 const x=obj(input);if(!x)return null;
 if(stage==="plan"){
  if(typeof x.prompt!=="string"||!x.prompt.trim()||x.prompt.length>700||!Array.isArray(x.checks)||x.checks.length<1||x.checks.length>5||!x.checks.every(k=>QA_CHECKS.includes(k)))return null;
  return {prompt:x.prompt,checks:[...new Set(x.checks)]};
 }
 if(typeof x.summary!=="string"||!x.summary.trim()||x.summary.length>500||typeof x.nextCheck!=="string"||x.nextCheck.length>250)return null;
 const proposal=hasBug&&typeof x.proposal==="string"&&x.proposal.trim()&&x.proposal.length<=400?x.proposal:null;
 return {summary:x.summary,nextCheck:x.nextCheck,proposal};
}

export function qaResponseSchema(stage:string){
 const s={type:"string"};
 return stage==="plan"?{type:"object",properties:{prompt:s,checks:{type:"array",items:{type:"string",enum:[...QA_CHECKS]},minItems:1,maxItems:5}},required:["prompt","checks"]}:{type:"object",properties:{summary:s,nextCheck:s,proposal:{type:["string","null"]}},required:["summary","nextCheck","proposal"]};
}
export function qaFailureCode(status:number,finish?:unknown,blocked=false){
 if(status!==200)return status===429?"provider-rate-limit":status===503?"provider-unavailable":status===400?"provider-bad-request":status===401||status===403?"provider-auth":"provider-http-error";
 if(blocked)return "provider-blocked";
 if(finish==="MAX_TOKENS")return "provider-token-limit";
 if(finish!=="STOP")return "provider-incomplete";
 return "invalid-output";
}
