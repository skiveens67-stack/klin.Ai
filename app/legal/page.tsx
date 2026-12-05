"use client";
import {useState} from "react";
import Link from "next/link";
import {PREVIEW_TERMS,PREVIEW_TERMS_VERSION,RESTRICTED_VERIFICATION_FEATURES} from "@/lib/klin-preview-terms";
import {downloadAgreement} from "@/components/legal/PreviewTermsGate";
export default function LegalPage(){
 const [notice,setNotice]=useState("");
 async function copy(){try{const r=await fetch("/api/preview-terms",{cache:"no-store"});const d=await r.json();if(!r.ok||!d.record)throw Error();downloadAgreement(d.record);setNotice("Your signed copy is ready.")}catch{setNotice("Sign in and complete the agreement before saving your signed copy.")}}
 return <main className="klin-guide-page" style={{maxWidth:760,margin:"auto",padding:20}}><h1>Legal center</h1><p>Klin preview terms · {PREVIEW_TERMS_VERSION}</p><Link href="/account" className="klin-guide-secondary">Account</Link><section className="klin-guide-panel"><h2>Agreement copies</h2><button onClick={()=>downloadAgreement()} className="klin-guide-secondary">Save terms</button><button onClick={()=>void copy()} className="klin-guide-secondary">Save my signed copy</button><p role="status">{notice}</p></section><section className="klin-guide-panel"><h2>Identity verification</h2><p>These are planned requirements. Document verification is not enabled yet. Do not send passports, government IDs or selfies to ordinary chat or support.</p>{RESTRICTED_VERIFICATION_FEATURES.map(([feature,requirement])=><div key={feature}><h3>{feature}</h3><p>{requirement}</p></div>)}</section>{PREVIEW_TERMS.map(([title,body])=><section key={title} className="klin-guide-panel"><h2>{title}</h2><p>{body}</p></section>)}</main>
}
