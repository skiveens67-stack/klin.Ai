// Proposed memory entitlements, not a live billing change.
export const MEMORY_LIMITS={free:100,plus:200,creator:300,pro:400,galaxy:500,family_fortress:600,studio_pro:750,developer:1000,merchant_enterprise:1000,ultimate:1500,business:2000,enterprise:3000} as const;
export const MAX_PREVIEW_MEMORIES=3000;
// Infinite is not purchasable yet. Never treat an unrecognized plan as unlimited.
export function memoryLimit(plan:string){return Object.hasOwn(MEMORY_LIMITS,plan)?MEMORY_LIMITS[plan as keyof typeof MEMORY_LIMITS]:MEMORY_LIMITS.free;}
export function memoryUsage(count:number,limit:number){
 if(!Number.isSafeInteger(count)||count<0||count>MAX_PREVIEW_MEMORIES||!Number.isSafeInteger(limit)||limit<1||limit>MAX_PREVIEW_MEMORIES)throw Error("Invalid memory usage");
 return {count,limit,remaining:Math.max(0,limit-count),full:count>=limit,overLimit:count>limit,maySave:count<limit,mayEdit:true,mayDelete:true,mayRead:true};
}
// A user may select a bounded handoff from their own conversation. No external
// summarizer, storage mutation, deletion, or new conversation creation here.
export function prepareChatHandoff(summary:string){
 if(typeof summary!=="string"||!summary.trim()||summary.length>6000)throw Error("Invalid chat summary");
 return {kind:"untrusted-chat-summary" as const,text:summary.trim(),permanentMemorySlots:0,requiresUserReview:true};
}
