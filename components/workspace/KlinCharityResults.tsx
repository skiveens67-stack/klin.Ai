"use client";
import {useState,useEffect} from "react";
type Row={charity_id:string;name:string;category:string;votes:number;place?:number};
type Results={year:number;enabled:boolean;christmas:Row[]|null;winners:Row[]|null};
export default function KlinCharityResults(){
 const [year,setYear]=useState(new Date().getFullYear()),[result,setResult]=useState<Results|null>(null),[error,setError]=useState("");
 useEffect(()=>{let active=true;fetch("/api/gives-back/results?year="+year,{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Results unavailable.");if(active){setResult(d);setError("");}}).catch(e=>{if(active){setResult(null);setError(e instanceof Error?e.message:"Results unavailable.");}});return()=>{active=false};},[year]);
 return <section className="klin-guide-panel"><h2>Charity results</h2><label>Election year<input type="number" min={2026} max={new Date().getFullYear()} value={year} onChange={e=>{setResult(null);setError("");setYear(Number(e.target.value));}}/></label>{error&&<p role="alert">{error}</p>}{!result&&!error&&<p>Loading results…</p>}{result&&!result.enabled&&<p>Election storage is not enabled on this preview.</p>}{result?.enabled&&<><h3>Christmas recipients</h3>{result.christmas?["homeless","animal","children"].map(c=><div key={c}><h4>{c}</h4>{result.christmas?.filter(x=>x.category===c).map(x=><p key={x.charity_id}>{x.name} · {x.votes} votes</p>)}</div>):<p>Not published before December 25 or verified slate unavailable.</p>}<h3>Annual winners</h3>{result.winners?result.winners.map(x=><p key={x.charity_id}>{x.place}. {x.name} · {x.category} · {x.votes} votes</p>):<p>Not published until voting closes, or verified slate unavailable.</p>}</>}<p>These rankings do not initiate donations or payments.</p></section>
}
