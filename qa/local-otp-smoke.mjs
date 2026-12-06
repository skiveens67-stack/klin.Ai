// Small disposable local verification smoke test, never hosted or external mail.
import {createClient} from "@supabase/supabase-js";
import {randomUUID} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:54321",mail="http://127.0.0.1:54324";
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.NEXT_PUBLIC_SUPABASE_URL!==url||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)throw Error("Isolated local auth only");
const client=()=>createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const name="qa-otp-"+randomUUID(),email=name+"@example.invalid",c=client();
const result={localOnly:true,externalEmails:0,requested:false,captured:false,verified:false,replayDenied:false,sessionConfirmed:false,actualHostedCapacity:"unknown"};
try{
 const sent=await c.auth.signInWithOtp({email,options:{shouldCreateUser:true}});if(sent.error)throw Error("Local OTP request failed");result.requested=true;
 let code;
 for(let i=0;i<20&&!code;i++){
  const list=await fetch(mail+"/api/v1/mailbox/"+name,{redirect:"error",signal:AbortSignal.timeout(3000)});
  if(list.ok){const rows=await list.json();if(Array.isArray(rows)&&rows.length){const id=String(rows[0].id);if(!/^[a-zA-Z0-9_.-]+$/.test(id))throw Error("Invalid local mail id");
   const msg=await fetch(mail+"/api/v1/mailbox/"+name+"/"+encodeURIComponent(id),{redirect:"error",signal:AbortSignal.timeout(3000)});
   if(msg.ok){const m=await msg.json();code=JSON.stringify(m.body??{}).match(/KLIN QA CODE: *([0-9]{6})/)?.[1];}
  }}
  if(!code)await sleep(500);
 }
 if(!code)throw Error("Local captured OTP unavailable");result.captured=true;
 const checked=await c.auth.verifyOtp({email,token:code,type:"email"});if(checked.error||!checked.data.session)throw Error("Local OTP verification failed");result.verified=true;
 const user=await c.auth.getUser();result.sessionConfirmed=!user.error&&user.data.user?.email===email;
 const replay=await client().auth.verifyOtp({email,token:code,type:"email"});result.replayDenied=!!replay.error&&!replay.data.session;
 await c.auth.signOut({scope:"local"});
}catch(e){result.reason=e instanceof Error?e.message:"Local test failed";}
console.log("KLIN_OTP_SMOKE="+JSON.stringify(result));
if(!result.requested||!result.captured||!result.verified||!result.replayDenied||!result.sessionConfirmed)process.exitCode=1;
