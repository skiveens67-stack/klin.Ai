// Real isolated mailbox round trip. No hosted credentials, no generated/faked model output.
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
import {randomUUID,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
const app="http://127.0.0.1:3000",url="http://127.0.0.1:54321",database="postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const env=process.env;
// Next normalizes loopback request URLs to localhost; keep the client origin identical.
const browserOrigin="http://localhost:3000";
if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.NEXT_PUBLIC_SUPABASE_URL!==url||env.KLIN_QA_APP_URL!==app||!env.SUPABASE_SERVICE_ROLE_KEY||!env.NEXT_PUBLIC_SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)throw Error("Isolated local configuration required");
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
for(const w of workers){
 const entry={worker:w.label,authenticated:false,received:false,replied:false};results.push(entry);
 let s;try{
  s=await session(w);entry.authenticated=true;
  const get=await request(s);const mine=get.data?.messages;
  if(get.status!==200||get.data?.worker!==w.label||mine?.length!==1||mine[0]?.body!==ping||mine[0]?.id!==ids.get(w.label))throw Error("Mailbox ownership mismatch");
  if(w.label==="qa-01"){const wrongOrigin=await request(s,{action:"receive",id:mine[0].id},"https://invalid.example");originDenied=wrongOrigin.status===403;if(!originDenied)throw Error("Foreign origin was not rejected");const cross=await request(s,{action:"receive",id:ids.get("qa-02")});isolation=cross.status===409;if(!isolation)throw Error("Cross-worker request expected 409; got "+cross.status+" "+String(cross.data?.error||"").slice(0,100));}
  const ack=await request(s,{action:"receive",id:mine[0].id});if(ack.status!==200)throw Error("Acknowledge failed: "+ack.status+" "+String(ack.data?.error||"").slice(0,100));entry.received=true;
  const answer="Connectivity ACK from "+w.label;
  const reply=await request(s,{action:"reply",id:mine[0].id,reply:answer});if(reply.status!==200)throw Error("Reply failed: "+reply.status+" "+String(reply.data?.error||"").slice(0,100));
  const verify=await request(s);entry.replied=verify.status===200&&verify.data?.messages?.[0]?.reply===answer&&!!verify.data.messages[0].replied_at;
  if(w.label==="qa-01"){const again=await request(s,{action:"reply",id:mine[0].id,reply:answer});duplicate=again.status===409;if(!duplicate)throw Error("Duplicate response not denied");}
 }catch(e){entry.reason=e instanceof Error?e.message:"Test failed";}finally{if(s)await s.client.auth.signOut({scope:"local"}).catch(()=>{});}
 console.log("QA_WORKER="+JSON.stringify(entry));
}
const stored=await admin.from("klin_qa_messages").select("worker_id,received_at,reply,replied_at").eq("batch_id",batch);
if(stored.error)throw Error("Unable to verify persisted replies");
const summary={queued:59,authenticated:results.filter(x=>x.authenticated).length,acknowledged:stored.data.filter(x=>x.received_at).length,replied:stored.data.filter(x=>x.replied_at&&x.reply==="Connectivity ACK from "+x.worker_id).length,verifiedWorkers:results.filter(x=>x.replied).length,isolation,duplicate,originDenied,mode:"real local authenticated HTTP connectivity; deterministic worker replies, not Gemini",productionAccounts:0};
console.log("QA_MAILBOX_SUMMARY="+JSON.stringify(summary));
if(summary.authenticated!==59||summary.acknowledged!==59||summary.replied!==59||summary.verifiedWorkers!==59||!isolation||!duplicate||!originDenied)process.exitCode=1;
