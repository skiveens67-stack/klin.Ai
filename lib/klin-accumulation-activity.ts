// Proposed opt-in promotional accumulation eligibility; never a paid entitlement gate.
export const ACCUMULATION_ACTIVITY_POLICY={
 windowMs:72*60*60*1000,minimumEarnedGemsUsed:100,minimumActiveChatSeconds:3600,
 appliesTo:"extra_promotional_accumulation_only",enabled:false
} as const;
// Only trusted server aggregates may populate this input. Use net settled earned-Gem
// debits on genuine completed services; exclude transfers, refunds, exchange loops,
// purchased Gems, dummy requests, test accounts and reversed transactions.
// Count verified foreground interaction intervals, union overlapping sessions,
// exclude idle tabs, waiting for generation, bots and passive page-open time.
// Do not collect activity on other sites or apps.
export type ActivitySummary={
 windowStartMs:number;windowEndMs:number;netEarnedGemsSpent:number;activeChatSeconds:number;
 verified:boolean;optedIn:boolean;abuseFlag:boolean;
};
export function promotionalAccumulationEligibility(summary:ActivitySummary,nowMs:number,enabled=false){
 const preserve={preserveEarnedBalances:true,preservePaidBenefits:true,preserveBaseRenewals:true} as const;
 if(!enabled)return {...preserve,eligible:false,reason:"disabled"} as const;
 if(!summary.verified||!summary.optedIn||summary.abuseFlag||
 !Number.isSafeInteger(nowMs)||!Number.isSafeInteger(summary.windowStartMs)||summary.windowEndMs!==nowMs||
 summary.windowStartMs!==nowMs-ACCUMULATION_ACTIVITY_POLICY.windowMs||
 !Number.isSafeInteger(summary.netEarnedGemsSpent)||summary.netEarnedGemsSpent<0||
 !Number.isSafeInteger(summary.activeChatSeconds)||summary.activeChatSeconds<0||summary.activeChatSeconds>259200)
 return {...preserve,eligible:false,reason:"unverified_or_ineligible"} as const;
 const gemsRemaining=Math.max(0,ACCUMULATION_ACTIVITY_POLICY.minimumEarnedGemsUsed-summary.netEarnedGemsSpent);
 const secondsRemaining=Math.max(0,ACCUMULATION_ACTIVITY_POLICY.minimumActiveChatSeconds-summary.activeChatSeconds);
 return {...preserve,eligible:gemsRemaining===0&&secondsRemaining===0,reason:gemsRemaining===0&&secondsRemaining===0?"qualified":"not_qualified",gemsRemaining,secondsRemaining} as const;
}
// No deduction, forfeiture, billing, tracking or award occurs here.
// Any actual bonus must have a separately approved budget, unique grant ID,
// server-side validation and transactional settlement before activation.
