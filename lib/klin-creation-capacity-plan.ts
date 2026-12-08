// Platform-level design targets, not live quotas or authorization to spend.
export const CREATION_DAILY_TARGETS={image:30000,video:30000,website:10000,app:5000,game:5000} as const;
export type CreationKind=keyof typeof CREATION_DAILY_TARGETS;
export type VerifiedCreationPool={
 id:string;kind:CreationKind;verifiedAtMs:number;approved:boolean;
 // Effective completed jobs, not API requests or raw credits. Use independent, non-overlapping quota pools.
 providerJobsPerDay:number;computeJobsPerDay:number;fundedJobsPerDay:number;
};
// Planning only: a shared credit balance must be allocated across pools before use.
// The database and executor must enforce actual budgets atomically.
export function planCreationAllowance(pools:readonly VerifiedCreationPool[],now=Date.now()){
 if(!Number.isFinite(now))throw Error("Invalid clock");
 const totals:Record<CreationKind,number>={image:0,video:0,website:0,app:0,game:0};
 const seen=new Set<string>();
 for(const p of pools){
  if(!Object.hasOwn(totals,p.kind)||typeof p.id!=="string"||!p.id||seen.has(p.id))throw Error("Invalid or overlapping pool");
  seen.add(p.id);
  if(p.approved!==true||!Number.isFinite(p.verifiedAtMs)||p.verifiedAtMs>now||now-p.verifiedAtMs>86400000)continue;
  const caps=[p.providerJobsPerDay,p.computeJobsPerDay,p.fundedJobsPerDay];
  if(!caps.every(n=>Number.isSafeInteger(n)&&n>=0))continue;
  totals[p.kind]=Math.min(CREATION_DAILY_TARGETS[p.kind],totals[p.kind]+Math.min(...caps));
 }
 return {targets:CREATION_DAILY_TARGETS,verifiedPlanningAllowance:totals,combined: Object.values(totals).reduce((a,b)=>a+b,0),liveEnabled:false as const};
}
