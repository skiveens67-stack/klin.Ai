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

// Product ceilings, not provisioned or validated capacity.
// Count active platform sessions across every region; a user on two platforms
// consumes two session slots. Actual operating limits must be lower until tested.
export const KLIN_PLATFORM_CEILINGS={web:25000000,app:50000000,combined:50000000} as const;
export type KlinPlatform="web"|"app";
export type PlatformCounts=Readonly<Record<KlinPlatform,number>>;
export function canAdmitPlatformSession(platform:KlinPlatform,counts:PlatformCounts,verifiedLimits:PlatformCounts & {combined:number}){
 if(platform!=="web"&&platform!=="app")return false;
 if(![counts.web,counts.app,verifiedLimits.web,verifiedLimits.app,verifiedLimits.combined].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
 return counts[platform]<Math.min(KLIN_PLATFORM_CEILINGS[platform],verifiedLimits[platform])&&
  counts.web+counts.app<Math.min(KLIN_PLATFORM_CEILINGS.combined,verifiedLimits.combined);
}
// A distributed implementation must classify the authenticated client on the
// server, check counts and reserve atomically, renew active leases, expire idle
// sessions and release on logout. Never trust client-supplied counters or labels.
export interface SharedSessionAdmission {
 acquire(input:{platform:KlinPlatform;sessionId:string;ttlMs:number}):Promise<{renew:()=>Promise<boolean>;release:()=>Promise<void>}|null>;
}

// Historical comparison sample, not a current industry capacity measurement.
// Targets only: never authorize increased provider quota or admission on this basis.
export const KLIN_THROUGHPUT_TARGET={comparisonMessagesPerSecond:13600,minimumShare:0.7,targetMessagesPerSecond:10000,planningUtilization:0.7} as const;
export function throughputRequirements(rate:number,meanSeconds:number,requestsPerMessage=1,utilization=KLIN_THROUGHPUT_TARGET.planningUtilization as number,secondsBetweenMessages=300){
 if(![rate,meanSeconds,requestsPerMessage,secondsBetweenMessages].every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(utilization)||utilization<=0||utilization>1)throw Error("Invalid throughput assumptions");
 return {completedMessagesPerSecond:rate,providerRequestsPerSecond:rate*requestsPerMessage,processingSlots:Math.ceil(rate*meanSeconds*requestsPerMessage/utilization),activeChatUsers:Math.floor(rate*secondsBetweenMessages),comparisonShare:rate/KLIN_THROUGHPUT_TARGET.comparisonMessagesPerSecond};
}

// Deployed private synthetic admission prototype; not a production entitlement or provider quota.
export const KLIN_CHAT_ADMISSION_DESIGN_V2={logicalSlots:71429,shards:1024,meanSeconds:5,targetMessagesPerSecond:10000,planningUtilization:0.7,liveTrafficEnabled:false} as const;
export function chatAdmissionShardLimit(shard:number){
 const {logicalSlots,shards}=KLIN_CHAT_ADMISSION_DESIGN_V2;
 if(!Number.isInteger(shard)||shard<0||shard>=shards)throw Error("Invalid admission shard");
 return Math.floor(logicalSlots/shards)+(shard<logicalSlots%shards?1:0);
}
