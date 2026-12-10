// Proposed membership policy. Counts are entitlements, not provider capacity.
// Existing media amounts retained. Do not activate new billing or ledger rules from this catalog.
export const UNLIMITED_PLAN="klin_infinite" as const;
export const MEDIA_ALLOWANCES={
 free:{images:5,videos:3},plus:{images:20,videos:4},creator:{images:25,videos:5},pro:{images:30,videos:6},galaxy:{images:35,videos:7},family_fortress:{images:40,videos:8},studio_pro:{images:45,videos:9},developer:{images:50,videos:10},merchant_enterprise:{images:55,videos:11},ultimate:{images:60,videos:12},business:{images:80,videos:16},enterprise:{images:100,videos:20}
} as const;
export type MediaPlan=keyof typeof MEDIA_ALLOWANCES;
export const INFINITE_PLAN={code:UNLIMITED_PLAN,name:"Klin Infinite",purchaseOnly:true,rewardEligible:false,trialEligible:false,price:700,checkoutEnabled:false,plannedUnlimitedGems:true,plannedUnlimitedMessages:true,plannedUnlimitedMemory:true,starterGems:null,mediaCountLimit:null,buildCountLimit:null,gemCostStillApplies:true} as const;
const rewardPlans=new Set(["plus","creator","pro","galaxy","family_fortress","studio_pro","developer","merchant_enterprise","ultimate","business","builder_starter","builder_pro","builder_business","klin_v6_ultra"]);
export function isRewardEligiblePlan(code:string){return rewardPlans.has(code);}
export function mediaGrantPolicy(code:string){
 const known=Object.hasOwn(MEDIA_ALLOWANCES,code)?code as MediaPlan:"free";
 return {...MEDIA_ALLOWANCES[known],periodDays:known==="free"?7:1,carryover:true};
}
export type AllowanceBalance={images:number;videos:number};
export type MediaKind=keyof AllowanceBalance;
// Pure ledger arithmetic. Storage must lock the user row and record a unique
// grant ID, settlement ID or exchange ID in the same transaction as each change.
export function addAllowanceGrant(balance:AllowanceBalance,grant:AllowanceBalance):AllowanceBalance{
 const images=balance.images+grant.images,videos=balance.videos+grant.videos;
 if(![balance.images,balance.videos,grant.images,grant.videos,images,videos].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error("Invalid allowance balance");
 return {images,videos};
}
export function quoteAllowanceExchange(input:{balance:AllowanceBalance;kind:MediaKind;quantity:number;approvedGemRate:number|null}){
 const {balance,kind,quantity,approvedGemRate:rate}=input;
 if(kind!=="images"&&kind!=="videos")throw Error("Invalid creation category");
 if(![balance.images,balance.videos,quantity].every(n=>Number.isSafeInteger(n)&&n>=0)||quantity<1||quantity>balance[kind])throw Error("Insufficient allowance");
 if(rate===null||!Number.isSafeInteger(rate)||rate<1||!Number.isSafeInteger(quantity*rate))throw Error("Exchange rate not approved");
 return {remaining:{...balance,[kind]:balance[kind]-quantity},gems:quantity*rate};
}
// No cash value. Exchange execution must be atomic, limited to finite earned
// allowances, idempotent, and unable to mint purchased-only Gems. The rate must
// be configured by the owner; Infinite access cannot be exchanged for Gems.
export function creationEligibility(input:{balance:AllowanceBalance;kind:MediaKind;gemBalance:number;gemCost:number;verifiedInfinitePurchase:boolean}){
 if(input.kind!=="images"&&input.kind!=="videos"||![input.balance.images,input.balance.videos,input.gemBalance,input.gemCost].every(n=>Number.isSafeInteger(n)&&n>=0))return {allowed:false,reason:"invalid"} as const;
 if(input.gemBalance<input.gemCost)return {allowed:false,reason:"gems"} as const;
 if(!input.verifiedInfinitePurchase&&input.balance[input.kind]<1)return {allowed:false,reason:"allowance"} as const;
 return {allowed:true,reason:"eligible"} as const;
}
