// Real isolated mailbox round trip. No hosted credentials, no generated/faked model output.
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
import {randomUUID,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,writeFile,rename} from "node:fs/promises";
import {runMailboxCapacity} from "./mailbox-capacity.mjs";
import {getGeminiWorker} from "./gemini-worker.mjs";
import {assignedJob,TASK,resultText} from "./assigned-worker.mjs";
import {readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {recordMailbox} from "./record-mailbox.mjs";
const app="http://127.0.0.1:3000",url="http://127.0.0.1:54321",database="postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const env=process.env;
// Next normalizes loopback request URLs to localhost; keep the client origin identical.
const browserOrigin="http://localhost:3000";
if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.NEXT_PUBLIC_SUPABASE_URL!==url||env.KLIN_QA_APP_URL!==app||!env.SUPABASE_SERVICE_ROLE_KEY||!env.NEXT_PUBLIC_SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)throw Error("Isolated local configuration required");
if(env.KLIN_QA_GEMINI_BRIDGE==="YES"){
 const ready=await getGeminiWorker().preflight();
 console.log("QA_GEMINI_PREFLIGHT="+JSON.stringify(ready));
 if(!ready.ready||ready.remaining<118)throw Error("Gemini bridge not ready for a complete 59-worker run; no paid calls attempted.");
}
const admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const batch=randomUUID(),workers=[],results=[];
const ping="QA connectivity test: acknowledge this message and reply with your assigned worker ID.";
function safeId(value){if(!/^[0-9a-f-]{36}$/i.test(value))throw Error("Invalid generated ID");return value;}
async function create(label,worker=false){
 const email=label+"-"+randomUUID()+"@example.invalid",password=randomBytes(30).toString("base64url")+"!Aa1";
 const r=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{synthetic_qa:worker}});
 if(r.error||!r.data.user)throw Error("Local synthetic auth creation failed");
 return {email,password,id:safeId(r.data.user.id)};
}
async function session(w){
 const jar=new Map();
 const client=createServerClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{cookies:{getAll:()=>Array.from(jar,([name,value])=>({name,value})),setAll:items=>{for(const item of items){if(item.value)jar.set(item.name,item.value);else jar.delete(item.name);}}}});
 const signed=await client.auth.signInWithPassword({email:w.email,password:w.password});
 if(signed.error||signed.data.user?.id!==w.id)throw Error("Local sign-in failed");
 const u=await client.auth.getUser();if(u.error||u.data.user?.id!==w.id)throw Error("Authenticated identity mismatch");
 const cookie=()=>Array.from(jar,([k,v])=>k+"="+encodeURIComponent(v)).join("; ");
 return {client,cookie};
}
async function request(s,body,origin=browserOrigin){
 const r=await fetch(browserOrigin+"/api/qa/mailbox",{method:body?"POST":"GET",headers:{"cookie":s.cookie(),"origin":origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(20000)});
 let data;try{data=await r.json()}catch{data=null}return {status:r.status,data};
}
const owner=await create("qa-synthetic-sender");
for(let n=1;n<=59;n++){const label="qa-"+String(n).padStart(2,"0");workers.push({...await create(label,true),label});}
const bindings=workers.map(w=>"update public.klin_qa_mailboxes set auth_user_id='"+w.id+"' where worker_id='"+w.label+"';").join("\n");
execFileSync("psql",[database,"-v","ON_ERROR_STOP=1","-q"],{input:bindings,stdio:["pipe","ignore","ignore"]});
const queued=await admin.from("klin_qa_messages").insert(workers.map(w=>({batch_id:batch,worker_id:w.label,sender_id:owner.id,body:ping}))).select("id,worker_id");
if(queued.error||queued.data?.length!==59)throw Error("Expected exactly 59 queued messages");
console.log("QA_QUEUED=59");
const ids=new Map(queued.data.map(x=>[x.worker_id,x.id]));
let isolation=false,duplicate=false,originDenied=false;
const capture=env.KLIN_QA_RECORD_MAILBOX==="YES";
const roles=JSON.parse(await readFile(new URL("./accounts.json",import.meta.url),"utf8"));
if(roles.length!==59||new Set(roles.map(r=>r.id)).size!==59)throw Error("Invalid worker roster");
const assignedResults=[],assignmentBatch=randomUUID(),browserResults=[],uiBatch=randomUUID(),uiPing="Recorded QA browser test: acknowledge and reply in your mailbox.";
let browser=null,recordRoot=null;
// Keep a private checkpoint even when the mailbox, later assertions, or cleanup fail.
// Never emit raw model advice, session state or recording contents in public CI logs.
async function checkpointAssigned(){
 if(!recordRoot)return;
 const results=assignedResults.map(r=>({...r,findingKind:r.status==="smoke-fail"?"route-retest-required":r.challenge?.detected===true?"seeded-practice-only":r.status==="public-surface-only"?"surface-only":"not-verified",featureActionsVerified:false}));
 const summary={scope:"isolated local QA; partial checkpoint, not full feature tests",expected:59,assigned:results.length,verified:results.filter(r=>r.mailboxVerified===true).length,recordings:results.filter(r=>r.recordingVerified===true).length,featureActionsVerified:0,privateDelivery:"not verified"};
 const temp=join(recordRoot,"assigned-report.tmp");
 await writeFile(temp,JSON.stringify({summary,results},null,2),{mode:0o600});
 await rename(temp,join(recordRoot,"assigned-report.json"));
}
if(capture){
 const {chromium}=await import("playwright");browser=await chromium.launch({headless:true,env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^ACTIONS_ID_TOKEN_|^KLIN_QA_(GEMINI_KEY|VERCEL_BYPASS|EVIDENCE_TOKEN)/.test(k)))});
 recordRoot=env.KLIN_QA_EVIDENCE_DIR||await mkdtemp(join(tmpdir(),"klin-qa-private-"));await mkdir(recordRoot,{recursive:true,mode:0o700});
 const seeded=await admin.from("klin_qa_messages").insert(workers.map(w=>({batch_id:uiBatch,worker_id:w.label,sender_id:owner.id,body:uiPing})));
 if(seeded.error){await browser.close();throw Error("Could not queue browser test batch");}
 const jobs=await admin.from("klin_qa_messages").insert(workers.map(w=>({batch_id:assignmentBatch,worker_id:w.label,sender_id:owner.id,body:TASK})));
 if(jobs.error){await browser.close();throw Error("Could not queue assigned worker jobs");}
}
try{
for(const w of workers){
 const entry={worker:w.label,authenticated:false,received:false,replied:false};results.push(entry);
 let s;try{
  s=await session(w);entry.authenticated=true;
  const get=await request(s);const mine=get.data?.messages;
  if(get.status!==200||get.data?.worker!==w.label||(mine?.filter(m=>m.id===ids.get(w.label)&&m.body===ping).length!==1)||mine.length!==(capture?3:1))throw Error("Mailbox ownership mismatch");
  const original=mine.find(m=>m.id===ids.get(w.label));
  if(w.label==="qa-01"){const wrongOrigin=await request(s,{action:"receive",id:original.id},"https://invalid.example");originDenied=wrongOrigin.status===403;if(!originDenied)throw Error("Foreign origin was not rejected");const cross=await request(s,{action:"receive",id:ids.get("qa-02")});isolation=cross.status===409;if(!isolation)throw Error("Cross-worker request expected 409; got "+cross.status+" "+String(cross.data?.error||"").slice(0,100));}
  const ack=await request(s,{action:"receive",id:original.id});if(ack.status!==200)throw Error("Acknowledge failed: "+ack.status+" "+String(ack.data?.error||"").slice(0,100));entry.received=true;
  const answer="Connectivity ACK from "+w.label;
  const reply=await request(s,{action:"reply",id:original.id,reply:answer});if(reply.status!==200)throw Error("Reply failed: "+reply.status+" "+String(reply.data?.error||"").slice(0,100));
  const verify=await request(s);entry.replied=verify.status===200&&verify.data?.messages?.some(m=>m.id===original.id&&m.reply===answer&&!!m.replied_at)===true;
  if(w.label==="qa-01"){const again=await request(s,{action:"reply",id:original.id,reply:answer});duplicate=again.status===409;if(!duplicate)throw Error("Duplicate response not denied");}
  if(capture&&browser&&recordRoot){
   const r=await recordMailbox(browser,{worker:w.label,cookie:s.cookie(),body:uiPing,answer:"Browser ACK from "+w.label,root:recordRoot});browserResults.push(r);console.log("QA_BROWSER="+JSON.stringify(r));
   const job=mine.find(m=>m.body===TASK);const role=roles.find(r=>r.id===w.label);if(!job||!role)throw Error("Missing assigned job");
   const ackJob=await request(s,{action:"receive",id:job.id});if(ackJob.status!==200)throw Error("Assigned job acknowledgement failed");
   const result=await assignedJob(browser,{role,cookie:s.cookie(),root:recordRoot});assignedResults.push(result);
   await checkpointAssigned();
   const answer=resultText(result);const sent=await request(s,{action:"reply",id:job.id,reply:answer});if(sent.status!==200)throw Error("Assigned report delivery failed");
   const check=await request(s);result.mailboxVerified=check.status===200&&check.data?.messages?.some(m=>m.id===job.id&&m.reply===answer&&m.replied_at)===true;
   await checkpointAssigned();
   console.log("QA_ASSIGNED="+JSON.stringify({worker:result.worker,feature:result.feature,status:result.status,findingKind:result.status==="smoke-fail"?"route-retest-required":result.challenge?.detected===true?"seeded-practice-only":result.status==="public-surface-only"?"surface-only":"not-verified",planSource:result.planSource,geminiAnalysis:!!result.aiAnalysis,recordingVerified:result.recordingVerified,mailboxVerified:result.mailboxVerified,challengeDetected:result.challenge?.detected??null,proposalPending:result.status==="smoke-fail"&&(!!result.proposal||!!result.aiAnalysis?.proposal),fixtureAdvice:result.challenge?.detected===true&&!!result.aiAnalysis?.proposal}));
  }
 }catch(e){entry.reason=e instanceof Error?e.message:"Test failed";}finally{if(s)await s.client.auth.signOut({scope:"local"}).catch(()=>{});}
 console.log("QA_WORKER="+JSON.stringify(entry));
}
}finally{try{await checkpointAssigned();}finally{if(browser)await browser.close();}}
const stored=await admin.from("klin_qa_messages").select("worker_id,received_at,reply,replied_at").eq("batch_id",batch);
if(stored.error)throw Error("Unable to verify persisted replies");
const summary={queued:59,authenticated:results.filter(x=>x.authenticated).length,acknowledged:stored.data.filter(x=>x.received_at).length,replied:stored.data.filter(x=>x.replied_at&&x.reply==="Connectivity ACK from "+x.worker_id).length,verifiedWorkers:results.filter(x=>x.replied).length,isolation,duplicate,originDenied,mode:"real local authenticated HTTP connectivity; deterministic worker replies, not Gemini",productionAccounts:0};
console.log("QA_MAILBOX_SUMMARY="+JSON.stringify(summary));
if(summary.authenticated!==59||summary.acknowledged!==59||summary.replied!==59||summary.verifiedWorkers!==59||!isolation||!duplicate||!originDenied)process.exitCode=1;

if(capture){
 const ui=await admin.from("klin_qa_messages").select("worker_id,received_at,reply,replied_at").eq("batch_id",uiBatch);
 if(ui.error)throw Error("Unable to verify persisted browser replies");
 const browserReadbackFailures=ui.data.filter(r=>!r.replied_at||r.reply!=="Browser ACK from "+r.worker_id).map(r=>r.worker_id);
 const report={expected:59,visible:browserResults.filter(r=>r.visible).length,acknowledged:ui.data.filter(r=>r.received_at).length,replied:ui.data.filter(r=>r.replied_at&&r.reply==="Browser ACK from "+r.worker_id).length,recordings:browserResults.filter(r=>r.recordingComplete).length,screenshots:browserResults.filter(r=>r.screenshotComplete).length,scope:"synthetic mailbox UI only",delivery:"ephemeral runner storage; no public artifacts",modelGenerated:false};
 console.log("QA_BROWSER_SUMMARY="+JSON.stringify(report));
 if(browserReadbackFailures.length)console.log("QA_BROWSER_READBACK_FAILURES="+JSON.stringify(browserReadbackFailures));
 if(["visible","acknowledged","replied","recordings","screenshots"].some(k=>report[k]!==59))process.exitCode=1;
 const jobs=await admin.from("klin_qa_messages").select("worker_id,received_at,replied_at,reply").eq("batch_id",assignmentBatch);
 if(jobs.error)throw Error("Could not verify assigned reports");
 const summary={scope:"local authenticated assigned route smoke; not hosted autonomous AI",expected:59,assigned:assignedResults.length,acknowledged:jobs.data.filter(x=>x.received_at).length,reported:jobs.data.filter(x=>x.replied_at&&x.reply).length,verified:assignedResults.filter(x=>x.mailboxVerified).length,recordings:assignedResults.filter(x=>x.recordingVerified).length,aiPlans:assignedResults.filter(x=>x.planSource==="gemini").length,geminiAnalyses:assignedResults.filter(x=>!!x.aiAnalysis).length,geminiProposals:assignedResults.filter(x=>x.status==="smoke-fail"&&!!x.aiAnalysis?.proposal).length,fixtureAdvice:assignedResults.filter(x=>x.challenge?.detected===true&&!!x.aiAnalysis?.proposal).length,featureActionsVerified:0,privateDelivery:"runner-local only",productionAccounts:0};
 await writeFile(join(recordRoot,"assigned-report.json"),JSON.stringify({summary,results:assignedResults.map(r=>({...r,findingKind:r.status==="smoke-fail"?"route-retest-required":r.challenge?.detected===true?"seeded-practice-only":r.status==="public-surface-only"?"surface-only":"not-verified",featureActionsVerified:false}))},null,2),{mode:0o600});
 console.log("QA_ASSIGNED_SUMMARY="+JSON.stringify(summary));
 if(["assigned","acknowledged","reported","verified","recordings"].some(k=>summary[k]!==59))process.exitCode=1;
 if(env.KLIN_QA_GEMINI_BRIDGE==="YES"&&(summary.aiPlans!==59||summary.geminiAnalyses!==59))process.exitCode=1;
}

// Run only the bounded local HTTP benchmark, not a production stress test.
if(env.KLIN_QA_CONCURRENT_MAILBOX==="YES"){
 const sessions=[];
 try{
  for(const w of workers)sessions.push({label:w.label,session:await session(w)});
  const report=await runMailboxCapacity({
   workers:sessions,
   request,
   async seed(current){
    const id=randomUUID(),r=await admin.from("klin_qa_messages").insert(current.map(w=>({batch_id:id,worker_id:w.label,sender_id:owner.id,body:"Concurrent isolated mailbox test"}))).select("id,worker_id");
    if(r.error||r.data?.length!==current.length)throw Error("Concurrent batch seed failed");
    return {id,ids:new Map(r.data.map(x=>[x.worker_id,x.id]))};
   },
   async verify(id){
    const r=await admin.from("klin_qa_messages").select("worker_id,received_at,replied_at,reply").eq("batch_id",id);
    if(r.error)throw Error("Concurrent batch verification failed");
    return r.data.filter(x=>x.received_at&&x.replied_at&&x.reply==="Concurrent local ACK "+x.worker_id).length;
   }
  });
  console.log("QA_CONCURRENT_SUMMARY="+JSON.stringify(report));
  if(recordRoot)await writeFile(join(recordRoot,"concurrent-report.json"),JSON.stringify(report,null,2),{mode:0o600});
  if(report.stop||report.highestPassed!==59)process.exitCode=1;
 }finally{for(const w of sessions)await w.session.client.auth.signOut({scope:"local"}).catch(()=>{});}
}
