// Pure transaction policy, not a payment processor or escrow account.
const id=(x:unknown)=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const money=(n:number)=>Number.isSafeInteger(n)&&n>0;
const time=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function exchangeQuote(grossCents:number){
 if(!money(grossCents))throw Error("Invalid sale amount");
 const commissionCents=Number(BigInt(grossCents)*BigInt(15)/BigInt(100));
 return {grossCents,commissionCents,sellerBeforeOtherFeesCents:grossCents-commissionCents,currency:"USD" as const};
}
export type Auction={id:string;seller:string;startsAt:number;endsAt:number;startingCents:number;highest:{buyer:string;amountCents:number;bidId:string}|null;closed:boolean};
export function placeBusinessBid(a:Auction,input:{buyer:string;bidId:string;amountCents:number;verifiedBuyer:boolean;now:number}):Auction{
 if(!a||!id(a.id)||!id(a.seller)||!id(input.buyer)||!id(input.bidId)||input.buyer===a.seller||input.verifiedBuyer!==true||a.closed!==false||!time(input.now)||!time(a.startsAt)||!time(a.endsAt)||a.endsAt<=a.startsAt||input.now<a.startsAt||input.now>=a.endsAt||!money(a.startingCents)||!money(input.amountCents)||input.amountCents<a.startingCents||a.highest!==null&&(!money(a.highest.amountCents)||input.amountCents<=a.highest.amountCents||input.bidId===a.highest.bidId))throw Error("Bid not eligible");
 return {...a,highest:{buyer:input.buyer,amountCents:input.amountCents,bidId:input.bidId}};
}
export function closeBusinessAuction(a:Auction,now:number){
 if(a.closed!==false||!time(now)||!time(a.endsAt)||now<a.endsAt)throw Error("Auction not ready to close");
 return {...a,closed:true};
}
export type Sale={id:string;seller:string;buyer:string;amountCents:number;state:"awaiting-funds"|"funds-confirmed"|"transfer-review"|"settled"|"disputed";partnerReference:string|null};
export type SaleEvent={kind:"funds"|"ownership-reviewed"|"settled"|"dispute";saleId:string;partnerReference:string;amountCents:number;verifiedPartnerEvent:boolean;approvedOwnershipTransfer?:boolean};
export function transitionSale(s:Sale,e:SaleEvent):Sale{
 if(!s||!id(s.id)||!id(s.seller)||!id(s.buyer)||s.seller===s.buyer||!money(s.amountCents)||!e||e.saleId!==s.id||e.verifiedPartnerEvent!==true||!id(e.partnerReference)||e.amountCents!==s.amountCents||s.partnerReference!==null&&s.partnerReference!==e.partnerReference)throw Error("Verified partner evidence required");
 if(s.state==="awaiting-funds"&&e.kind==="funds"&&s.partnerReference===null)return {...s,state:"funds-confirmed",partnerReference:e.partnerReference};
 if(s.state==="funds-confirmed"&&e.kind==="ownership-reviewed"&&e.approvedOwnershipTransfer===true&&s.partnerReference!==null)return {...s,state:"transfer-review"};
 if(s.state==="transfer-review"&&e.kind==="settled"&&s.partnerReference!==null)return {...s,state:"settled"};
 if((s.state==="funds-confirmed"||s.state==="transfer-review")&&e.kind==="dispute")return {...s,state:"disputed"};
 throw Error("Illegal sale transition");
}
// Store bid IDs and partner event IDs durably with row locks. Verify ownership externally. No transfers, purchases or payouts are performed here.
