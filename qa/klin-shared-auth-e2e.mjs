// Real local Supabase Auth + PostgREST and Next route; no production accounts.
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
const app="http://127.0.0.1:3197",db="http://127.0.0.1:54321";
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.NEXT_PUBLIC_SUPABASE_URL!==db||process.env.KLIN_SHARED_CONTROL_ENABLED!=="true"||process.env.VERCEL_ENV!=="preview")throw Error("Local isolated fixture only");
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(key&&service&&key!==service,"Missing distinct local keys");
const admin=createClient(db,service,{auth:{persistSession:false,autoRefreshToken:false}});
const accounts=[];
const report=[];
function pass(name){report.push(name);console.log("PASS "+name)}
async function account(){
 const email="qa-control-"+randomUUID()+"@example.invalid",password=randomBytes(24).toString("base64url")+"!Aa1";
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{synthetic_qa:true}});
 assert.ok(!created.error&&created.data.user,"Local fixture account failed");
 accounts.push(created.data.user.id);
 const jar=new Map();
 const client=createServerClient(db,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:rows=>{for(const row of rows){if(row.value)jar.set(row.name,row.value);else jar.delete(row.name)}}}});
 const signed=await client.auth.signInWithPassword({email,password});
 assert.ok(!signed.error&&signed.data.session&&signed.data.user?.id===created.data.user.id,"Local sign-in failed");
 const verified=await client.auth.getUser();assert.equal(verified.data.user?.id,created.data.user.id);
 return {id:created.data.user.id,client,cookie:()=>[...jar].map(([k,v])=>k+"="+encodeURIComponent(v)).join("; ")};
}
async function req(who,body,status,origin="http://localhost:3197"){
 const headers={Host:"localhost:3197",...(who?{Cookie:who.cookie()}:{}),...(body?{Origin:origin,"Content-Type":"application/json"}:{})};
 const r=await fetch(app+"/api/shared-controls",{method:body?"POST":"GET",headers,...(body?{body:JSON.stringify(body)}:{}),redirect:"manual",signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,status,"Shared controls HTTP "+(body?.action??"GET"));
 assert.match(r.headers.get("cache-control")??"",/no-store/);
 return r.json();
}
let ready=false;
for(let i=0;i<40;i++){try{const r=await fetch(app+"/api/health",{signal:AbortSignal.timeout(2000)});await r.body?.cancel();if(r.status<500){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,1000))}
assert.ok(ready,"App did not start");
try{
 const a=await account(),b=await account();pass("two real isolated authenticated sessions");
 const config={name:"Fixture Klin",purpose:"Test ownership",rules:"Be brief",appearance:"blue",voice:"device",memoryEnabled:false};
 await req(null,null,401);await req(a,{action:"save-assistant",config},403,"https://untrusted.invalid");
 await req(a,{action:"save-assistant",config:{...config,disableSafety:true}},400);pass("anonymous, cross-origin and privilege injection denied");
 const made=await req(a,{action:"save-assistant",config},201),draft=made.assistant;
 assert.equal(draft.config.name,config.name);assert.equal(draft.revision,1);
 assert.equal((await req(a,null,200)).assistants.length,1);assert.equal((await req(b,null,200)).assistants.length,0);
 await req(b,{action:"save-assistant",id:draft.id,revision:1,config},409);await req(b,{action:"delete-assistant",id:draft.id,revision:1},409);pass("assistant owner isolation");
 const changed=await req(a,{action:"save-assistant",id:draft.id,revision:1,config:{...config,name:"Edited"}},200);assert.equal(changed.assistant.revision,2);
 await req(a,{action:"save-assistant",id:draft.id,revision:1,config},409);
 const direct=await a.client.from("klin_personal_drafts_v3").select("id");assert.ok(direct.error,"Direct table grants must be denied");
 const directRpc=await a.client.rpc("klin_task_start_v3",{p_owner:a.id,p_id:randomUUID(),p_revision:1});assert.ok(directRpc.error,"Direct worker RPC must be denied");pass("stale updates and direct database privilege escalation denied");
 const id=randomUUID(),task=await req(a,{action:"draft-task",id,description:"Synthetic timed task",durationSeconds:60},201);
 assert.equal(task.executionEnabled,false);assert.equal(task.task.state,"draft");
 await req(b,{action:"cancel",id,revision:1},409);await req(a,{action:"start",id,revision:1},400);
 assert.equal((await req(b,null,200)).tasks.length,0);pass("task ownership and no client dispatch");
 const started=await admin.rpc("klin_task_start_v3",{p_owner:a.id,p_id:id,p_revision:1});assert.equal(started.data,true);
 await req(a,{action:"pause",id,revision:2},200);
 const approvalId=randomUUID();const approval=await req(a,{action:"approve-time",id,revision:3,approvalId,additionalSeconds:60,explicitApproval:true},200);assert.equal(approval.chargesAuthorized,false);assert.equal(approval.executionEnabled,false);
 const apply=await admin.rpc("klin_task_apply_time_v3",{p_owner:a.id,p_id:id,p_approval:approvalId,p_revision:3});assert.equal(apply.data,true);
 const paused=(await req(a,null,200)).tasks.find(t=>t.id===id);assert.equal(paused.state,"paused");assert.equal(paused.revision,4);
 await req(a,{action:"cancel",id,revision:4},200);await req(a,{action:"delete-assistant",id:draft.id,revision:2},200);
 assert.equal((await req(a,null,200)).assistants.length,0);pass("explicit extension stays paused; cancellation and deletion work");
 console.log("Authenticated local end-to-end groups: "+report.length);
}finally{let cleaned=0;for(const uid of accounts){const r=await admin.auth.admin.deleteUser(uid);if(!r.error)cleaned++}assert.equal(cleaned,accounts.length,"Synthetic account cleanup failed")}
