// Membership policy: unknown or inactive memberships never increase duration.
export const VIDEO_PLAN_SECONDS={free:3,plus:6,creator:6,pro:8,galaxy:8,family_fortress:9,studio_pro:10,developer:10,merchant_enterprise:12,ultimate:12,business:15,enterprise:15} as const;
type Subscription={plan_code?:string;status?:string;current_period_end?:string|null};
export function videoSeconds(subs:Subscription[],now=Date.now()){let cap=3;for(const s of subs){if(!["active","trialing"].includes(s.status??"")||s.current_period_end&&!(Date.parse(s.current_period_end)>now))continue;const code=s.plan_code;if(code&&Object.hasOwn(VIDEO_PLAN_SECONDS,code))cap=Math.max(cap,VIDEO_PLAN_SECONDS[code as keyof typeof VIDEO_PLAN_SECONDS]);}return cap;}
export function grokEstimatedCents(seconds:number){return Number.isInteger(seconds)&&seconds>=3&&seconds<=15?seconds*2:null;}
