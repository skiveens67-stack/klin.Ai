"use client";
import {useState} from "react";
const money=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);
type Quote={charityCents?:number;handlingCents?:number;commissionCents?:number;sellerBeforeOtherFeesCents?:number};
export default function KlinGivingQuotes({mode}:{mode:"charity"|"exchange"}){
 const [amount,setAmount]=useState(mode==="charity"?"100":"5000"),[quote,setQuote]=useState<Quote|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const charity=mode==="charity";
 async function calculate(e:React.FormEvent){e.preventDefault();setQuote(null);setError("");if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount)){setError("Enter a valid dollar amount.");return;}setBusy(true);try{
  const r=await fetch(charity?"/api/gives-back/quote":"/api/marketplace/quote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amountCents:Math.round(Number(amount)*100)})});const d=await r.json();if(!r.ok)throw Error(d.error||"Estimate unavailable.");setQuote(d.quote);
 }catch(e){setError(e instanceof Error?e.message:"Estimate unavailable.");}finally{setBusy(false)}}
 return <section className="klin-guide-panel"><h2>{charity?"Donation estimate":"Business sale estimate"}</h2><p>{charity?"95% goes to the charity and 5% covers handling.":"Klin’s proposed 15% commission is separate from processor fees and taxes."}</p><form onSubmit={calculate}><label>Amount in USD<input inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);setQuote(null)}} required maxLength={14}/></label><button disabled={busy} className="klin-guide-primary" type="submit">{busy?"Calculating…":"Calculate estimate"}</button></form>{error&&<p role="alert">{error}</p>}{quote&&<div role="status">{charity?<><p>Charity receives: <strong>{money(quote.charityCents??0)}</strong></p><p>Handling: {money(quote.handlingCents??0)}</p></>:<><p>Seller receives before other fees: <strong>{money(quote.sellerBeforeOtherFeesCents??0)}</strong></p><p>Klin commission: {money(quote.commissionCents??0)}</p></>}</div>}<p>No money is collected or transferred. Verified financial partner setup is still required.</p></section>
}
