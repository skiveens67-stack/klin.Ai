// Non-custodial preview only: no bank accounts, money movement or balance mutation.
const id=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const cents=(v:number)=>Number.isSafeInteger(v)&&v>=0;
export type SpendQuote={id:string;owner:string;beneficiary:string;currency:"USD";amountCents:number;expiresAt:number};
export type BankEvidence={owner:string;partnerAccount:string;availableCents:number;asOf:number;verified:boolean};
export type SpendApproval={quoteId:string;owner:string;beneficiary:string;currency:"USD";amountCents:number;approved:boolean;used:boolean;approvedAt:number};
export function authorizeBankSpend(q:SpendQuote,a:SpendApproval,b:BankEvidence,now:number){
 if(!q||!a||!b||![q.id,q.owner,q.beneficiary,b.partnerAccount].every(id)||q.currency!=="USD"||!cents(q.amountCents)||q.amountCents===0||!cents(now)||!cents(q.expiresAt)||now>=q.expiresAt||!cents(a.approvedAt)||a.approvedAt>now||a.approvedAt>=q.expiresAt||now-a.approvedAt>300000||a.approved!==true||a.used!==false||a.quoteId!==q.id||a.owner!==q.owner||a.beneficiary!==q.beneficiary||a.currency!==q.currency||a.amountCents!==q.amountCents)return {allowed:false,reason:"approval-required"} as const;
 if(b.owner!==q.owner||b.verified!==true||!cents(b.asOf)||b.asOf>now||now-b.asOf>60000||!cents(b.availableCents))return {allowed:false,reason:"verified-balance-required"} as const;
 if(b.availableCents<q.amountCents)return {allowed:false,reason:"insufficient-funds"} as const;
 return {allowed:true,reason:"eligible",approval:{...a,used:true},liveTransfer:false} as const;
}
// Production requires licensed partner, fresh account and business checks, atomic reservation and idempotency. A returned eligibility result is never proof of a transfer.
