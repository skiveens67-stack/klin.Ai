import {isRewardEligiblePlan} from "./klin-membership-allowance";
// Disabled until owner approves campaign budget and transactional integrations.
export const IDLE_PROMOTION={idleMs:12*60_000,gems:500,trialMs:7*24*60*60_000,offerMs:15*60_000,recipientCooldownMs:7*24*60*60_000} as const;
export const IDLE_PROMOTION_MESSAGE="Special offer! Send Klin a message now to earn 500 Gems and choose one eligible Klin plan free for 7 days (excludes Klin Infinite). No automatic renewal or payment required.";
export type PromotionCandidate={userId:string;optedIn:boolean;eligible:boolean;lastOfferAtMs:number|null};
export function eligiblePromotionRecipients(candidates:readonly PromotionCandidate[],nowMs:number){
 return candidates.filter(c=>c.userId&&c.optedIn&&c.eligible&&(c.lastOfferAtMs===null||nowMs-c.lastOfferAtMs>=IDLE_PROMOTION.recipientCooldownMs));
}
export function mayOfferIdlePromotion(input:{enabled:boolean;nowMs:number;lastRealMessageAtMs:number;offerAlreadySentForIdlePeriod:boolean;remainingReservedRewardSlots:number;eligiblePlanCodes:readonly string[]}){
 return input.enabled&&Number.isFinite(input.nowMs)&&Number.isFinite(input.lastRealMessageAtMs)&&input.nowMs-input.lastRealMessageAtMs>=IDLE_PROMOTION.idleMs&&!input.offerAlreadySentForIdlePeriod&&Number.isSafeInteger(input.remainingReservedRewardSlots)&&input.remainingReservedRewardSlots>0&&input.eligiblePlanCodes.some(isRewardEligiblePlan);
}
// Trusted scheduler: randomly select one eligible opted-in user, reserve campaign
// budget and record the unique idle episode atomically, then dispatch in-app offer.
// Do not generate artificial messages or use rewards as a substitute for reliable hosting.
// Only a real authenticated message accepted after issuance and before expiration qualifies.
// The selected user may choose one enabled, eligible plan, subject to normal access rules.
// Grant 500 gems and a seven-day promotional entitlement atomically and idempotently;
// preserve paid subscriptions, never auto-renew or charge, and enforce normal quotas.
// No claims from test accounts, no client-supplied eligibility, no duplicate claims.
// No notifications or grants are performed by this policy module.

// Use at both offer selection and eventual claim validation. Never grant a plan from arbitrary input.
export function idleRewardPlanCodes(codes:readonly string[]){return [...new Set(codes.filter(isRewardEligiblePlan))];}
