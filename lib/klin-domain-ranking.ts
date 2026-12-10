// Read-only GoDaddy quote normalization. Values are cents under the existing route contract.
export type DomainQuote={domain:string;available:boolean;years:number;registrationPrice:number|null;renewalPrice:number|null;premium:boolean;currency:"USD"};
const usd=(m:unknown):m is {currencyCode:"USD";value:number}=>!!m&&typeof m==="object"&&(m as {currencyCode?:unknown}).currencyCode==="USD"&&Number.isSafeInteger((m as {value?:unknown}).value)&&Number((m as {value?:unknown}).value)>=0;
type Price={term?:unknown;period?:unknown;price?:unknown;renewalPrice?:unknown};
type Item={domain?:unknown;available?:unknown;inventory?:unknown;error?:unknown;prices?:unknown};
export function rankDomainQuotes(items:unknown,candidates:readonly string[],options:{sort?:"upfront"|"three-year";budgetCents?:number}={}):DomainQuote[]{
 if(!Array.isArray(items)||items.length>100||!Array.isArray(candidates)||candidates.length>50||candidates.some(x=>typeof x!=="string"||x.length>253||!x.split(".").every(l=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)))||options.sort!==undefined&&!["upfront","three-year"].includes(options.sort)||options.budgetCents!==undefined&&(!Number.isSafeInteger(options.budgetCents)||options.budgetCents<0))throw Error("Invalid quote input");
 const wanted=new Set(candidates),counts=new Map<string,number>();
 for(const item of items as Item[])if(item&&typeof item.domain==="string"&&wanted.has(item.domain))counts.set(item.domain,(counts.get(item.domain)??0)+1);
 const rows:DomainQuote[]=[];
 for(const item of items as Item[]){
  if(!item||typeof item.domain!=="string"||counts.get(item.domain)!==1||item.error||typeof item.available!=="boolean")continue;
  const terms=Array.isArray(item.prices)?(item.prices as Price[]).filter(p=>p&&p.term==="YEAR"&&Number.isSafeInteger(p.period)&&Number(p.period)>0&&Number(p.period)<=10&&usd(p.price)).sort((a,b)=>(a.price as {value:number}).value-(b.price as {value:number}).value):[];
  const term=terms[0],years=term?Number(term.period):1,registrationPrice=term&&usd(term.price)?term.price.value/100:null;
  const renewalPrice=term&&usd(term.renewalPrice)?term.renewalPrice.value/100/years:null;
  if(options.budgetCents!==undefined&&(registrationPrice===null||Math.round(registrationPrice*100)>options.budgetCents))continue;
  rows.push({domain:item.domain,available:item.available,years,registrationPrice,renewalPrice,premium:item.inventory==="PREMIUM",currency:"USD"});
 }
 const cost=(q:DomainQuote)=>q.registrationPrice===null?Infinity:options.sort==="three-year"?(q.years>=3?q.registrationPrice:q.renewalPrice===null?Infinity:q.registrationPrice+q.renewalPrice*(3-q.years)):q.registrationPrice;
 return rows.sort((a,b)=>Number(b.available)-Number(a.available)||(cost(a)-cost(b))||((a.renewalPrice??Infinity)-(b.renewalPrice??Infinity))||a.domain.localeCompare(b.domain));
}
