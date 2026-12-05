// Run only against an isolated LOCAL QA app and LOCAL Supabase instance.
// No production keys, paid provider calls, checkout, real user content, or automatic code changes.
import {readFile,writeFile,mkdir,stat} from "node:fs/promises";
import {randomBytes} from "node:crypto";
import {qaRoute} from "./tool-routing.mjs";
import {generatePlan} from "./agent-brain.mjs";
import {attemptPreviewRepair} from "./repair-policy.mjs";
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
const local="http://127.0.0.1:54321",app="http://127.0.0.1:3000";
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.NEXT_PUBLIC_SUPABASE_URL!==local||process.env.KLIN_QA_APP_URL!==app)throw Error("Use an isolated local QA app and database; refusing any remote target.");
const key=process.env.SUPABASE_SERVICE_ROLE_KEY,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if(!key||!anon)throw Error("Local QA keys required.");
const accounts=JSON.parse(await readFile(new URL("./accounts.json",import.meta.url),"utf8"));
if(accounts.length!==50||new Set(accounts.map(a=>a.id)).size!==50)throw Error("Expected 50 distinct QA roles.");
const cycle=Number(process.env.KLIN_QA_CYCLE);
if(!Number.isSafeInteger(cycle)||cycle<0)throw Error("Launch via node qa/run-cycle.mjs to enforce rotation and cooldown.");
const assigned=accounts.map((tester,i)=>({...accounts[(i+cycle%accounts.length)%accounts.length],id:tester.id,workflowId:accounts[(i+cycle%accounts.length)%accounts.length].id}));
const {chromium}=await import("playwright");
const admin=createClient(local,key,{auth:{persistSession:false,autoRefreshToken:false}});
const runId=new Date().toISOString().replace(/[:.]/g,"-"),dir="qa-artifacts/"+runId;
await mkdir(dir,{recursive:true,mode:0o700});
const browser=await chromium.launch({headless:true});const report=[];
try{
 for(const role of assigned){
  const entry={id:role.id,workflowId:role.workflowId,cycle,feature:role.feature,brain:qaRoute(role,cycle),testPrompt:"Open "+role.path+" using a synthetic signed-in account. Check page response, redirect, browser errors and horizontal overflow; record all pages.",status:"blocked",scope:"authenticated page smoke only",durationMs:0};
  const start=Date.now();let userId,context,page;const captured=[];entry.recording={required:true,complete:false,pages:[]};
  try{
   const plan=await generatePlan(role,entry.brain);
   entry.testPrompt=plan.prompt;entry.planSource=plan.source;entry.planModel=plan.model??null;entry.brain.aiAgentActive=plan.source==="local-ai-broker";entry.requestedChecks=plan.checks;
   context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,recordVideo:{dir:dir+"/"+role.id, size:{width:390,height:844}}});
   // Block everything except the isolated app/database and local blob/data URLs.
   await context.route("**/*",route=>{const url=route.request().url();return url.startsWith(app+"/")||url.startsWith(local+"/")||/^(blob|data):/.test(url)?route.continue():route.abort()});
   let errors=0;context.on("page",p=>{captured.push(p);p.on("pageerror",()=>{errors++})});
   page=await context.newPage();
   if(!page.video())throw Error("Recording unavailable");

   const email=role.id+"-"+randomBytes(6).toString("hex")+"@example.test",password=randomBytes(32).toString("base64url")+"aA9!";
   const created=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{klin_qa:true}});
   if(created.error||!created.data.user)throw Error("Local QA user provisioning failed");
   userId=created.data.user.id;
   const jar=new Map();
   const auth=createServerClient(local,anon,{cookies:{getAll:()=>Array.from(jar,([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values)jar.set(name,value)}}});
   const signed=await auth.auth.signInWithPassword({email,password});
   if(signed.error)throw Error("QA sign in failed");
   await context.addCookies(Array.from(jar,([name,value])=>({name,value,url:app})));
   const response=await page.goto(app+role.path,{waitUntil:"domcontentloaded",timeout:20000});
   await page.waitForTimeout(1000);
   const visible=await page.locator("body").innerText();
   const redirected=new URL(page.url()).pathname==="/login"&&role.path!=="/login";
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+4);
   await page.screenshot({path:dir+"/"+role.id+".png"});
   entry.status=response?.ok()&&!redirected&&!errors&&visible.trim()?"smoke-pass":"smoke-fail";
   entry.httpStatus=response?.status()??null;entry.pageErrors=errors;entry.horizontalOverflow=overflow;entry.redirectedToLogin=redirected;
   if(overflow)entry.status="smoke-fail";
   entry.checkResults={"body-visible":Boolean(visible.trim()),"no-overflow":!overflow,"no-page-errors":errors===0,"not-login-redirect":!redirected,"header-visible":await page.locator("header:visible").count()>0};
   if(plan.checks.some(check=>!entry.checkResults[check]))entry.status="smoke-fail";
   if(entry.status==="smoke-fail")entry.repair=await attemptPreviewRepair(page,entry,dir).catch(()=>({status:"failed",reason:"Preview repair could not complete; no source change applied."}));
  }catch{entry.status="blocked";entry.reason="Provisioning, authentication, browser, or navigation failed; inspect local environment."}
  finally{
   // Closing the entire context finalizes all videos, including opened tabs and failed tests.
   if(page&&!page.isClosed())await page.screenshot({path:dir+"/"+role.id+"-final.png",timeout:5000}).catch(()=>{});
   let closed=false;
   if(context)try{await context.close();closed=true}catch{}
   if(closed){
    for(let i=0;i<captured.length;i++){
     const video=captured[i].video();if(!video)continue;
     const relative=role.id+"/page-"+String(i+1).padStart(2,"0")+".webm";
     try{await video.saveAs(dir+"/"+relative);const info=await stat(dir+"/"+relative);if(info.size>0)entry.recording.pages.push({file:relative,bytes:info.size})}catch{}
    }
   }
   entry.recording.complete=closed&&captured.length>0&&entry.recording.pages.length===captured.length;
   if(!entry.recording.complete){entry.status="blocked";entry.recording.reason="Missing or incomplete browser video; test result cannot count as a pass."}
   if(userId){const removed=await admin.auth.admin.deleteUser(userId);if(removed.error)entry.cleanup="manual cleanup required";}entry.durationMs=Date.now()-start;report.push(entry);await writeFile(dir+"/report.json",JSON.stringify({runId,cycle,synthetic:true,results:report},null,2),{mode:0o600});}
 }
}finally{await browser.close()}
console.log(JSON.stringify({runId,roles:report.length,smokePass:report.filter(r=>r.status==="smoke-pass").length,smokeFail:report.filter(r=>r.status==="smoke-fail").length,blocked:report.filter(r=>r.status==="blocked").length,report:dir+"/report.json"}));
