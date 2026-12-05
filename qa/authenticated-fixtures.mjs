// Authenticated local fixtures only. Never run against a hosted database or use production keys.
import {testSyntheticChat} from "./authenticated-chat.mjs";
import {randomUUID,randomBytes} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
export function localFixtureAllowed(env=process.env){
 return env.KLIN_QA_LOCAL_ONLY==="YES"&&env.KLIN_QA_APP_URL==="http://127.0.0.1:3000"&&env.NEXT_PUBLIC_SUPABASE_URL==="http://127.0.0.1:54321";
}
export async function runAuthenticatedFixtures(env=process.env){
 if(!localFixtureAllowed(env))throw Error("Local isolated fixture only");
 const id=env.KLIN_QA_RUN_ID;if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(id??""))throw Error("Guarded run ID required");
 const roles=JSON.parse(await readFile(new URL("./accounts.json",import.meta.url),"utf8"));
 if(roles.length!==59||new Set(roles.map(r=>r.id)).size!==59||roles.some(r=>!/^qa-(0[1-9]|[1-5][0-9])$/.test(r.id)))throw Error("Invalid QA roster");
 const dir="qa-artifacts/"+id;await mkdir(dir,{recursive:true,mode:0o700});
 const report={runId:id,synthetic:true,accounts:[],imageLimits:{status:"blocked",reason:"Not executed"},cleanup:{status:"not-started"},liveProviderCalls:0};
 const persist=()=>writeFile(dir+"/authenticated-fixtures.json",JSON.stringify(report,null,2),{mode:0o600});
 if(env.KLIN_QA_AUTH_FIXTURES_ENABLED!=="YES"||!env.SUPABASE_SERVICE_ROLE_KEY||!env.NEXT_PUBLIC_SUPABASE_ANON_KEY){report.reason="Local fixture keys or explicit enable flag missing";await persist();return;}
 const {createClient}=await import("@supabase/supabase-js");
 const opts={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
 const url="http://127.0.0.1:54321",admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,opts),created=[];
 let browser=null;if(env.KLIN_QA_BROWSER_CHAT_ENABLED==="YES"){try{const {chromium}=await import("playwright");browser=await chromium.launch({headless:true});}catch{report.browserChat="Playwright unavailable";}}
 try{
  for(const role of roles){
   const email=role.id+"-"+randomUUID()+"@example.invalid",password=randomBytes(32).toString("base64url")+"!Aa1";
   const entry={testerId:role.id,status:"blocked"};report.accounts.push(entry);
   const c=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{synthetic_qa:true}});
   if(c.error||!c.data.user){entry.reason="Local account creation failed";continue;}
   const uid=c.data.user.id;created.push({uid,role:role.id});
   const client=createClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,opts);
   const s=await client.auth.signInWithPassword({email,password});
   if(s.error||s.data.user?.id!==uid){entry.reason="Local sign-in failed";continue;}
   const u=await client.auth.getUser();entry.status=!u.error&&u.data.user?.id===uid?"authenticated":"blocked";
   await client.auth.signOut({scope:"local"});
   if(browser&&entry.status==="authenticated")entry.chat=await testSyntheticChat(browser,{testerId:role.id,email,password,dir},env);
  }
  const a=created.find(x=>x.role==="qa-23"),b=created.find(x=>x.role==="qa-24");
  if(a&&b){
   const allowance=await admin.rpc("klin_media_user_allowance",{p_user:a.uid});
   const cap=allowance.data?.images;
   if(!allowance.error&&Number.isInteger(cap)&&cap>0&&cap<=100){
    const rows=Array.from({length:cap},()=>({id:randomUUID(),user_id:a.uid,kind:"image",own_key:true,cost:1,purchased_debit:0,subscription_debit:0,state:"ready"}));
    const seeded=await admin.from("klin_media_generations").insert(rows);
    if(!seeded.error){
     const deniedShared=await admin.rpc("klin_reserve_media",{p_user:a.uid,p_id:randomUUID(),p_kind:"image",p_own:false});
     const deniedOwn=await admin.rpc("klin_reserve_media",{p_user:a.uid,p_id:randomUUID(),p_kind:"image",p_own:true});
     const other=await admin.rpc("klin_media_user_allowance",{p_user:b.uid});
     const count=await admin.from("klin_media_generations").select("id",{count:"exact",head:true}).eq("user_id",b.uid).eq("kind","image");
     const sharedBlocked=/Daily generation limit reached/i.test(deniedShared.error?.message??"");
     const ownBlocked=/Daily generation limit reached/i.test(deniedOwn.error?.message??"");
     const independent=!other.error&&other.data?.images===cap&&!count.error&&count.count===0;
     report.imageLimits={status:sharedBlocked&&ownBlocked&&independent?"partial-pass":"failed",cap,checks:{sharedProviderLimit:sharedBlocked,ownKeyLimit:ownBlocked,otherUserAllowanceUnchanged:independent},builtinRenderer:"not metered; authenticated export enforcement still pending",providerFallback:"not exercised by database test",note:"Synthetic rows; no generated images or provider requests. Other user's actual creation not tested."};
    }
   }
  }
 }finally{
  if(browser)await browser.close().catch(()=>{});
  let removed=0;for(const x of created){const result=await admin.auth.admin.deleteUser(x.uid);if(!result.error)removed++;}
  report.cleanup={status:removed===created.length?"complete":"incomplete",created:created.length,removed};await persist();
 }
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href)await runAuthenticatedFixtures();
