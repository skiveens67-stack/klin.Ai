import {randomBytes,createHash,timingSafeEqual} from "node:crypto";
// Process-local fixture. A production verifier and atomic shared store are required.
// This validates a trusted verification result; it is not itself a bot detector.
const idOk=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const hash=(s:string)=>createHash("sha256").update(s).digest();
type Scope={subject:string;session:string;purpose:"signup"|"unusual-activity"|"vote"|"sensitive-action"};
const scopes=["signup","unusual-activity","vote","sensitive-action"];
const valid=(s:Scope)=>s&&idOk(s.subject)&&idOk(s.session)&&scopes.includes(s.purpose);
const same=(a:Scope,b:Scope)=>a.subject===b.subject&&a.session===b.session&&a.purpose===b.purpose;
export function needsHumanCheck(input:{newSignup:boolean;unusualActivity:boolean;highRiskAction:boolean;sessionVerified:boolean}){
 return input.newSignup||input.unusualActivity||input.highRiskAction||!input.sessionVerified;
}
export function createVerificationFixture({clock=Date.now,maxPending=1000}:{clock?:()=>number;maxPending?:number}={}){
 if(!Number.isInteger(maxPending)||maxPending<1||maxPending>10000)throw Error("Invalid limit");
 const pending=new Map<string,{scope:Scope;digest:Buffer;expires:number;attempts:number}>();
 function now(){const n=clock();if(!Number.isSafeInteger(n)||n<0||n>Number.MAX_SAFE_INTEGER-300000)throw Error("Invalid clock");return n;}
 function sweep(){const t=now();for(const [k,v] of pending)if(v.expires<=t)pending.delete(k);}
 return {
  issue(scope:Scope){
   if(!valid(scope))throw Error("Invalid scope");sweep();
   if(pending.size>=maxPending||[...pending.values()].some(x=>same(x.scope,scope)))throw Error("Challenge pending or capacity full");
   const id=randomBytes(16).toString("hex"),nonce=randomBytes(32).toString("hex"),expires=now()+300000;
   pending.set(id,{scope:{...scope},digest:hash(nonce),expires,attempts:0});return {id,nonce,expires};
  },
  // trustedPassed must come from the server's approved verifier, NEVER a request body.
  consume(scope:Scope,id:string,nonce:string,trustedPassed:boolean){
   sweep();const row=pending.get(id);
   if(!valid(scope)||!row||!same(row.scope,scope))return false;
   row.attempts++;
   const ok=typeof nonce==="string"&&/^[a-f0-9]{64}$/.test(nonce)&&timingSafeEqual(row.digest,hash(nonce))&&trustedPassed===true;
   if(ok||row.attempts>=3)pending.delete(id);
   return ok;
  }
 };
}
