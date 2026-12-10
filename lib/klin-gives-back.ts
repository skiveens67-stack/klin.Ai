import {randomInt} from "node:crypto";
export const CHARITY_CATEGORIES=["homeless","animal","children"] as const;
type Category=typeof CHARITY_CATEGORIES[number];
type Charity={id:string;category:Category;verified:boolean};
const validId=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
function checked(pool:readonly Charity[]){
 if(!Array.isArray(pool)||pool.length>10000||pool.some(c=>!c||!validId(c.id)||!CHARITY_CATEGORIES.includes(c.category)||c.verified!==true)||new Set(pool.map(c=>c.id)).size!==pool.length)throw Error("Invalid verified charity pool");
}
export function selectCharities(pool:readonly Charity[]){
 checked(pool);return CHARITY_CATEGORIES.flatMap(category=>{
  const items=pool.filter(c=>c.category===category).map(c=>({...c}));if(items.length<10)throw Error("Not enough verified charities");
  for(let i=items.length-1;i>0;i--){const j=randomInt(i+1);[items[i],items[j]]=[items[j],items[i]];}return items.slice(0,10);
 });
}
function localDay(ms:number){
 if(!Number.isSafeInteger(ms)||ms<0||ms>8640000000000000)throw Error("Invalid clock");
 const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms));
 return p.find(x=>x.type==="year")!.value+"-"+p.find(x=>x.type==="month")!.value+"-"+p.find(x=>x.type==="day")!.value;
}
// Synthetic fixture: personKey must be issued by an authorized identity service.
// Never accept an identity key, eligibility flag or clock from the voter request.
export function createCharityElection(year:number,selected:readonly Charity[],clock=Date.now){
 checked(selected);if(!Number.isInteger(year)||year<2026||year>9999||selected.length!==30||CHARITY_CATEGORIES.some(c=>selected.filter(x=>x.category===c).length!==10))throw Error("Invalid election");
 const candidates=selected.map(c=>({...c})),ballots=new Map<string,{charityId:string;day:string}>();
 const start=year+"-12-22",end=year+"-12-31",christmas=year+"-12-25";
 function ranks(cutoff:string){
  const totals=new Map(candidates.map(c=>[c.id,0]));
  for(const b of ballots.values())if(b.day<=cutoff)totals.set(b.charityId,totals.get(b.charityId)!+1);
  // Ties use the precommitted random draw order, never administrator choice.
  return candidates.map((c,i)=>({...c,votes:totals.get(c.id)!,tieOrder:i})).sort((a,b)=>b.votes-a.votes||a.tieOrder-b.tieOrder);
 }
 return {
  vote(input:{personKey:string;verifiedPerson:boolean;charityId:string}){
   const day=localDay(clock());if(day<start||day>end||!validId(input.personKey)||input.verifiedPerson!==true||!candidates.some(c=>c.id===input.charityId))return false;
   const key=input.personKey+":"+day;if(ballots.has(key)||ballots.size>=100000)return false;ballots.set(key,{charityId:input.charityId,day});return true;
  },
  christmasRecipients(){if(localDay(clock())<christmas)throw Error("Christmas rankings not ready");const rows=ranks(year+"-12-24");return CHARITY_CATEGORIES.flatMap(c=>rows.filter(r=>r.category===c).slice(0,5));},
  finalWinners(){if(localDay(clock())<=end)throw Error("Voting still open");const rows=ranks(end);return rows.filter((r,i)=>rows.findIndex(x=>x.category===r.category)===i);}
 };
}
const cents=(n:number)=>Number.isSafeInteger(n)&&n>=0;
// Exact integer cents. Allocate rounding remainder to recipient; no money is moved.
export function donationQuote(amountCents:number){
 if(!cents(amountCents)||amountCents<1)throw Error("Invalid donation");
 const handlingCents=Number(BigInt(amountCents)*BigInt(5)/BigInt(100));return {charityCents:amountCents-handlingCents,handlingCents,amountCents};
}
export function annualGiving(profitCents:number){
 if(!Number.isSafeInteger(profitCents))throw Error("Invalid profit");
 const p=BigInt(Math.max(0,profitCents)),fund=p*BigInt(20)/BigInt(100),first=fund*BigInt(50)/BigInt(100),second=fund*BigInt(30)/BigInt(100),third=fund-first-second,trees=p*BigInt(2)/BigInt(100);
 return {first:Number(first),second:Number(second),third:Number(third),trees:Number(trees),retained:Number(p-fund-trees),treeTarget:100,christmasSeparate:true};
}
// Only verified settled payment events enter this synthetic idempotency ledger.
// Random donation-linked rewards are disabled pending promotion/payment review.
export function createDonationCelebrationFixture(){
 const seen=new Set<string>();
 return {record(input:{paymentId:string;settled:boolean;amountCents:number;anonymous:boolean;displayName:string}){
  if(!validId(input.paymentId)||input.settled!==true||seen.has(input.paymentId)||seen.size>=10000)return null;
  const quote=donationQuote(input.amountCents);
  if(!input.anonymous&&(typeof input.displayName!=="string"||!input.displayName.trim()||input.displayName.length>60))throw Error("Invalid donor name");
  seen.add(input.paymentId);return {eventId:input.paymentId,displayName:input.anonymous?"Anonymous":input.displayName,quote,danceSeconds:60,onlineUserGems:5,randomRewardEnabled:false,notificationsOptInOnly:true,liveDistribution:false};
 }};
}
