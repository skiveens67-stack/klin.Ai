// Explicitly opt in only after provider privacy, quota, and billing review.
// No credential values are stored in source; no automatic paid fallback.
export type AlternateBrain={apiKey:string;model:string;provider:string;endpoint:string};
export function alternateBrains(env:NodeJS.ProcessEnv=process.env):AlternateBrain[]{
 if(env.KLIN_ALTERNATE_BRAINS_ENABLED!=="true")return [];
 const out:AlternateBrain[]=[];
 const key=(v:string|undefined)=>{const s=v?.trim();return s&&s.length>=20&&s.length<=512&&!/\s/.test(s)?s:null};
 const model=(v:string|undefined)=>{const s=v?.trim();return s&&/^[a-zA-Z0-9@._:/-]{1,150}$/.test(s)?s:null};
 const groq=key(env.GROQ_API_KEY),gm=model(env.KLIN_GROQ_MODEL);
 if(env.KLIN_GROQ_FREE_PLAN_VERIFIED==="true"&&groq&&gm)out.push({apiKey:groq,model:gm,provider:"groq",endpoint:"https://api.groq.com/openai/v1/chat/completions"});
 const or=key(env.OPENROUTER_API_KEY);
 if(env.KLIN_OPENROUTER_FREE_PLAN_VERIFIED==="true"&&or)out.push({apiKey:or,model:"openrouter/free",provider:"openrouter",endpoint:"https://openrouter.ai/api/v1/chat/completions"});
 const cf=key(env.KLIN_CLOUDFLARE_CHAT_TOKEN),account=env.CLOUDFLARE_ACCOUNT_ID?.trim(),cm=model(env.KLIN_CLOUDFLARE_CHAT_MODEL);
 if(env.KLIN_CLOUDFLARE_FREE_PLAN_VERIFIED==="true"&&cf&&account&&/^[a-f0-9]{32}$/i.test(account)&&cm?.startsWith("@cf/"))out.push({apiKey:cf,model:cm,provider:"cloudflare",endpoint:"https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/v1/chat/completions"});
 return out;
}
export function capacityFallbackStatus(status:number){return status===429||status===503;}
// Targets are not measurements. A validated ceiling must be supplied independently.
export function trafficPolicy(active:number,target:5000000|50000000,validatedCeiling:number|null){
 if(!Number.isSafeInteger(active)||active<0||validatedCeiling===null||!Number.isSafeInteger(validatedCeiling)||validatedCeiling<1)return {mode:"unverified" as const,slowdown:null,ceiling:null};
 const ceiling=Math.min(target,validatedCeiling),requested=target===5000000?4500000:47500000;
 const slowdown=Math.min(requested,Math.max(1,Math.floor(ceiling*(target===5000000?0.9:0.95))));
 return {mode:active>=ceiling?"pause" as const:active>=slowdown?"slow" as const:"normal" as const,slowdown,ceiling};
}

// Proposed reserved membership shares (basis points), not measured capacity.
// Enterprise is a custom-quote tier; equal-priced memberships receive equal shares.
export const MEMBERSHIP_CAPACITY_SHARES={enterprise:2100,business:1700,ultimate:1300,merchant_enterprise:1000,developer:1000,studio_pro:800,family_fortress:600,galaxy:500,pro:400,creator:300,plus:200,free:100} as const;
export function membershipTarget(plan:keyof typeof MEMBERSHIP_CAPACITY_SHARES,target:5000000|50000000){
 return target*MEMBERSHIP_CAPACITY_SHARES[plan]/10000;
}

// Pure planning logic for a future globally coordinated admission controller.
// Demand is the count of distinct active/queued chat users, not lifetime accounts.
// Never lend from unknown telemetry or claim a target is validated capacity.
export const FREE_LOAN_LENDERS=["plus","creator","pro","galaxy","family_fortress"] as const;
type Lender=typeof FREE_LOAN_LENDERS[number];
type LoanCounts=Record<Lender,number>;
type ReleaseTarget=5000000|50000000;
const blankLoans=():LoanCounts=>({plus:0,creator:0,pro:0,galaxy:0,family_fortress:0});
const countOk=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export function freeRotationPolicy(input:{target:ReleaseTarget;validatedCeiling:number|null;freeDemand:number;paidDemand:LoanCounts;activeLoans:LoanCounts;cursor:number}){
 const {target,validatedCeiling,freeDemand,paidDemand,activeLoans}=input;
 const cursor=Number.isSafeInteger(input.cursor)?((input.cursor%5)+5)%5:0;
 const desired=blankLoans(),spare=blankLoans(),reclaim=blankLoans(),newLoans=blankLoans();
 if((target!==5000000&&target!==50000000)||!countOk(validatedCeiling)||validatedCeiling===0||!countOk(freeDemand)||!FREE_LOAN_LENDERS.every(p=>countOk(paidDemand?.[p])&&countOk(activeLoans?.[p]))){
  return {mode:"unverified" as const,freeBase:null,freeLimit:null,desired,spare,reclaim,newLoans,nextCursor:cursor};
 }
 const ceiling=Math.min(target,validatedCeiling);
 const base=(plan:keyof typeof MEMBERSHIP_CAPACITY_SHARES)=>Math.floor(ceiling*MEMBERSHIP_CAPACITY_SHARES[plan]/10000);
 const freeBase=base("free"),percent=target===5000000?90:95;
 // Protect paid users' full current demand plus a 10%/5% arrival buffer.
 for(const p of FREE_LOAN_LENDERS)spare[p]=Math.max(0,Math.floor(base(p)*percent/100)-paidDemand[p]);
 let remaining=Math.max(0,freeDemand-freeBase);
 let nextCursor=cursor;
 // Water-fill equally across available lenders. Bulk allocations keep work
 // bounded by the number of plans, even at 50M, with rotating remainder slots.
 const order=Array.from({length:5},(_,i)=>FREE_LOAN_LENDERS[(cursor+i)%5]);
 while(remaining>0){
  const available=order.filter(p=>desired[p]<spare[p]);
  if(!available.length)break;
  const chunk=Math.floor(remaining/available.length);
  if(chunk===0){
   for(const p of available){if(!remaining)break;desired[p]++;remaining--;nextCursor=(FREE_LOAN_LENDERS.indexOf(p)+1)%5;}
   break;
  }
  const step=Math.min(chunk,...available.map(p=>spare[p]-desired[p]));
  for(const p of available)desired[p]+=step;
  remaining-=step*available.length;
 }
 // Reclaim is a drain instruction, not a cancellation. Do not grant any new
 // loans until the central controller confirms reclaimed in-flight leases have
 // finished, rechecks global headroom, and atomically admits the next request.
 for(const p of FREE_LOAN_LENDERS){reclaim[p]=Math.max(0,activeLoans[p]-desired[p]);newLoans[p]=Math.max(0,desired[p]-activeLoans[p]);}
 if(FREE_LOAN_LENDERS.some(p=>reclaim[p]>0))for(const p of FREE_LOAN_LENDERS)newLoans[p]=0;
 return {mode:"planned" as const,freeBase,freeLimit:freeBase+Object.values(desired).reduce((a,b)=>a+b,0),desired,spare,reclaim,newLoans,nextCursor};
}
