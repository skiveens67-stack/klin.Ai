"use client";
import {useState,useEffect} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";

type NativePasskey=typeof PublicKeyCredential & {
 parseCreationOptionsFromJSON:(value:unknown)=>PublicKeyCredentialCreationOptions;
 parseRequestOptionsFromJSON:(value:unknown)=>PublicKeyCredentialRequestOptions;
};
function nativeAPI(){return typeof window!=="undefined"&&window.isSecureContext&&typeof PublicKeyCredential!=="undefined"&&typeof navigator.credentials?.get==="function"&&typeof (PublicKeyCredential as NativePasskey).parseCreationOptionsFromJSON==="function"&&typeof (PublicKeyCredential as NativePasskey).parseRequestOptionsFromJSON==="function"?PublicKeyCredential as NativePasskey:null}
async function call(path:string,method:string,body?:unknown,token?:string){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)throw Error("Passkey service is not configured.");
 const r=await fetch(url.replace(/\/$/,"")+"/auth/v1/passkeys"+(path?"/"+path:""),{method,headers:{apikey:key,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store"});
 const d=await r.json().catch(()=>null);
 if(!r.ok){if(r.status===404||d?.error_code==="passkey_disabled"||d?.error_code==="feature_disabled")throw Error("Passkeys have not been enabled for this site yet. Use your password.");if(r.status===429)throw Error("Too many requests. Try again later.");throw Error("Passkey request was not verified. Use your password or retry on the registered site.");}
 return d;
}
type SavedKey={id:string;friendly_name?:string;created_at?:string};
export default function PasskeyControls({mode}:{mode:"login"|"settings"}){
 const [supported,setSupported]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[keys,setKeys]=useState<SavedKey[]|null>(null);
 useEffect(()=>{setSupported(Boolean(nativeAPI()))},[]);
 async function sessionToken(){const client=createSupabaseBrowserClient();const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("Sign in again first.");return data.session.access_token}
 async function list(){const data=await call("","GET",undefined,await sessionToken());const rows=Array.isArray(data)?data:data?.passkeys;if(!Array.isArray(rows))throw Error("Unable to load passkeys.");setKeys(rows.filter((x:SavedKey)=>typeof x.id==="string"));}
 async function perform(action:"login"|"register"|"list"|"delete",id?:string){
 if(busy)return;setBusy(true);setNotice("");
 try{
 const api=nativeAPI();if(!api)throw Error("Open Klin in a supported browser such as Safari. Password sign-in is still available.");
 if(action==="list"){await list();return}
 if(action==="delete"){if(!id||!window.confirm("Remove this passkey? Keep your password or another passkey available."))return;await call(encodeURIComponent(id),"DELETE",undefined,await sessionToken());await list();setNotice("Passkey removed.");return}
 const registration=action==="register",token=registration?await sessionToken():undefined,flow=registration?"registration":"authentication";
 const challenge=await call(flow+"/options","POST",{},token);
 if(!challenge?.challenge_id||!challenge.options)throw Error("Passkey challenge unavailable.");
 const options=challenge.options.publicKey||challenge.options;
 const rp=registration?options.rp?.id:options.rpId;
 if(typeof rp!=="string"||!(location.hostname===rp||location.hostname.endsWith("."+rp)))throw Error("Use Klin's registered sign-in domain. Passkeys cannot be shared between unrelated preview addresses.");
 const credential=registration?await navigator.credentials.create({publicKey:api.parseCreationOptionsFromJSON(options)}):await navigator.credentials.get({publicKey:api.parseRequestOptionsFromJSON(options)});
 if(!credential||credential.type!=="public-key")throw Error("No passkey was selected.");
 const pk=credential as PublicKeyCredential & {toJSON:()=>unknown};
 if(typeof pk.toJSON!=="function")throw Error("This browser cannot serialize passkeys. Try Safari or Chrome.");
 const result=await call(flow+"/verify","POST",{challenge_id:challenge.challenge_id,credential:pk.toJSON()},token);
 if(registration){if(!result?.id)throw Error("Registration not confirmed.");setNotice("Passkey registered. You can sign in with your device next time.");try{await list()}catch{}}
 else {if(typeof result?.access_token!=="string"||typeof result?.refresh_token!=="string")throw Error("Sign-in was not confirmed.");const {error}=await createSupabaseBrowserClient().auth.setSession({access_token:result.access_token,refresh_token:result.refresh_token});if(error)throw Error("Unable to establish the session.");window.location.assign("/");}
 }catch(e){setNotice(e instanceof DOMException?"Passkey prompt canceled or unavailable. Your password still works.":e instanceof Error?e.message:"Passkey request failed.");}finally{setBusy(false)}
 }
 return <section style={{padding:"12px 0"}}>{mode==="settings"&&<><h2>Device passkeys</h2><p>Use Face ID, Touch ID, a device PIN or a security key. Klin never receives your biometric data.</p></>}
 <button type="button" className="auth-secondary" disabled={!supported||busy} onClick={()=>void perform(mode==="login"?"login":"register")}>{busy?"Checking…":mode==="login"?"Sign in with Face ID / passkey":"Add a Face ID / device passkey"}</button>
 {mode==="settings"&&<><button type="button" disabled={!supported||busy} onClick={()=>void perform("list")}>Manage passkeys</button>{keys?.map(k=><div key={k.id}><span>{k.friendly_name||"Device passkey"}</span> <button type="button" disabled={busy} onClick={()=>void perform("delete",k.id)}>Remove</button></div>)}{keys?.length===0&&<p>No registered passkeys.</p>}</>}
 {!supported&&<p className="auth-email-help">Device passkeys require a supported secure browser. Password sign-in remains available.</p>}{notice&&<p role="status" className="auth-email-help">{notice}</p>}
 </section>
}
