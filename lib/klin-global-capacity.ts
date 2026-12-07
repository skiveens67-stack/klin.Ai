/** Planning primitives only; shared atomic admission must be supplied by infrastructure. */
export const KLIN_CAPACITY_TARGETS=[500000,1000000,5000000,10000000,25000000,50000000] as const;
export type Workload="chat"|"image"|"video";
export type RegionPool={id:string;healthy:boolean;inFlight:number;limit:number;latencyMs:number};
export function selectRegion(pools:readonly RegionPool[]){
 return pools.filter(p=>p.healthy&&Number.isFinite(p.latencyMs)&&p.latencyMs>=0&&Number.isSafeInteger(p.limit)&&p.limit>0&&Number.isSafeInteger(p.inFlight)&&p.inFlight>=0&&p.inFlight<p.limit).sort((a,b)=>a.inFlight/a.limit-b.inFlight/b.limit||a.latencyMs-b.latencyMs||a.id.localeCompare(b.id))[0]??null;
}
export function capacityDemand(users:number,messagesPerMinute:number,meanSeconds:number,brainsPerMessage=1){
 if(![users,messagesPerMinute,meanSeconds,brainsPerMessage].every(n=>Number.isFinite(n)&&n>0))throw Error("Invalid capacity assumptions");
 const messagesPerSecond=users*messagesPerMinute/60;
 return {messagesPerSecond,providerRequestsPerSecond:messagesPerSecond*brainsPerMessage,inFlightProviderRequests:Math.ceil(messagesPerSecond*brainsPerMessage*meanSeconds)};
}
export interface SharedAdmission {
 // Implement atomically across all instances with expiring leases and idempotent release.
 acquire(input:{workload:Workload;provider:string;requestId:string;ttlMs:number}):Promise<{release:()=>Promise<void>}|null>;
}
export async function withSharedAdmission<T>(gate:SharedAdmission,input:Parameters<SharedAdmission["acquire"]>[0],work:()=>Promise<T>){
 const lease=await gate.acquire(input);
 if(!lease)return {admitted:false as const};
 try{return {admitted:true as const,value:await work()}}finally{await lease.release()}
}
