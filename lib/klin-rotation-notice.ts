// Server-owned rotation policy. This module does not schedule or deploy workers.
export const ROTATION_NOTICE_MS=30_000;
export const ROTATION_PAUSE_MS=3_000;
export const ROTATION_REWARD_GEMS=1;
export const ROTATION_WARNING="Sorry for the interruption! In 30 seconds, activity will briefly pause for approximately 3 seconds while Klin performs scheduled maintenance. Your activity will continue afterward. Affected signed-in users will receive 1 Gem for the inconvenience.";
export const ROTATION_PAUSE="Klin is briefly paused for scheduled maintenance. Your work is being preserved. Please do not resend requests.";
export const ROTATION_COMPLETE="Klin is back online. Thank you for your patience.";
export type RotationEvent={id:string;pauseAtMs:number;startedAtMs:number|null;resumedAtMs:number|null;cancelled:boolean};
export type RotationPhase="idle"|"warning"|"pause"|"complete"|"cancelled";
// Only the trusted controller may supply an event; clients never determine eligibility.
export function rotationPhase(event:RotationEvent,nowMs:number):RotationPhase{
 if(event.cancelled)return "cancelled";
 if(event.resumedAtMs!==null)return "complete";
 if(event.startedAtMs!==null)return "pause";
 return nowMs>=event.pauseAtMs-ROTATION_NOTICE_MS?"warning":"idle";
}
export function mayResume(event:RotationEvent,nowMs:number,replacementHealthy:boolean){
 return !event.cancelled&&event.startedAtMs!==null&&event.resumedAtMs===null&&replacementHealthy&&nowMs>=event.startedAtMs+ROTATION_PAUSE_MS;
}
// Implement using server-verified presence during the interruption, not client claims.
// The wallet transaction and unique event/account key must be committed atomically.
export interface RotationCompensationStore{
 awardOnce(input:{rotationId:string;userId:string;gems:1}):Promise<"awarded"|"already_awarded"|"ineligible">;
}
export async function compensateRotation(store:RotationCompensationStore,event:RotationEvent,userId:string,verifiedAffected:boolean){
 if(!verifiedAffected||!userId||!event.id||event.cancelled||event.startedAtMs===null||event.resumedAtMs===null||event.resumedAtMs<event.startedAtMs+ROTATION_PAUSE_MS)return "ineligible" as const;
 return store.awardOnce({rotationId:event.id,userId,gems:ROTATION_REWARD_GEMS});
}
// Integration requirements: broadcast warning to all connected clients;
// persist drafts, drain in-flight work and queue new writes with idempotency;
// if replacement is unhealthy, abort before pause or recover safely, never discard work;
// broadcast completion only after confirmed recovery. Do not expose infrastructure details.
// Award notification must follow successful durable wallet credit.
