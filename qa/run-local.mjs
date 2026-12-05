// Run only against an isolated LOCAL QA app and LOCAL Supabase instance.
// No production keys, paid provider calls, checkout, real user content, or automatic code changes.
import {readFile,writeFile,mkdir,stat} from "node:fs/promises";
import {runSeededChallenge} from "./seeded-challenges.mjs";
import {recordingLabel} from "./worker-metadata.mjs";
import {qaRoute} from "./tool-routing.mjs";
import {generatePlan,proposeRepair} from "./agent-brain.mjs";
import {validateRepair} from "./repair-policy.mjs";
const local="http://127.0.0.1:54321",app="http://127.0.0.1:3000";
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.NEXT_PUBLIC_SUPABASE_URL!==local||process.env.KLIN_QA_APP_URL!==app)throw Error("Use an isolated local QA app and database; refusing any remote target.");
const accounts=JSON.parse(await readFile(new URL("./accounts.json",import.meta.url),"utf8"));
if(accounts.length!==59||new Set(accounts.map(a=>a.id)).size!==59)throw Error("Expected 59 distinct QA roles.");
const cycle=Number(process.env.KLIN_QA_CYCLE);
if(!Number.isSafeInteger(cycle)||cycle<0)throw Error("Launch via node qa/run-cycle.mjs to enforce rotation and cooldown.");
const assigned=accounts.map((tester,i)=>({...accounts[(i+cycle%accounts.length)%accounts.length],id:tester.id,workflowId:accounts[(i+cycle%accounts.length)%accounts.length].id}));
const {chromium}=await import("playwright");
const runId=process.env.KLIN_QA_RUN_ID;if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(runId??""))throw Error("Missing guarded run ID");const dir="qa-artifacts/"+runId;
await mkdir(dir,{recursive:true,mode:0o700});
const browser=await chromium.launch({headless:true});const report=[];
try{
 for(const role of assigned){
  const entry={id:role.id,workflowId:role.workflowId,runId,cycle,feature:role.feature,path:role.path,brain:qaRoute(role,cycle),testPrompt:"Open "+role.path+" using a code-only unauthenticated QA worker. Check page response, redirect, browser errors and horizontal overflow; record all pages.",status:"blocked",scope:"code-only public route and authentication-boundary smoke",durationMs:0};
  const start=Date.now();let context,page;const captured=[];entry.recording={required:true,complete:false,pages:[]};
  try{
   const plan=await generatePlan(role,entry.brain);
   entry.testPrompt=plan.prompt;entry.planSource=plan.source;entry.planModel=plan.model??null;entry.brain.aiAgentActive=plan.source==="local-ai-broker";entry.requestedChecks=plan.checks;
   context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,recordVideo:{dir:dir+"/"+role.id, size:{width:390,height:844}}});
   // Block everything except the isolated app/database and local blob/data URLs.
   await context.route("**/*",route=>{const url=route.request().url();return url.startsWith(app+"/")||url.startsWith(local+"/")||/^(blob|data):/.test(url)?route.continue():route.abort()});
   let errors=0;context.on("page",p=>{captured.push(p);p.on("pageerror",()=>{errors++})});
   page=await context.newPage();
   if(!page.video())throw Error("Recording unavailable");

   entry.identityType="code-only";
   const response=await page.goto(app+role.path,{waitUntil:"domcontentloaded",timeout:20000});
   await page.waitForTimeout(1000);
   const visible=await page.locator("body").innerText();
   const redirected=new URL(page.url()).pathname==="/login"&&role.path!=="/login";
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+4);
   await page.screenshot({path:dir+"/"+role.id+".png"});
   entry.status=redirected?"auth-required":response?.ok()&&!errors&&visible.trim()?"smoke-pass":"smoke-fail";
   if(role.path!=="/login"&&entry.status==="smoke-pass"){entry.status="public-surface-only";}
   entry.httpStatus=response?.status()??null;entry.pageErrors=errors;entry.horizontalOverflow=overflow;entry.redirectedToLogin=redirected;
   if(overflow)entry.status="smoke-fail";
   entry.checkResults={"body-visible":Boolean(visible.trim()),"no-overflow":!overflow,"no-page-errors":errors===0,"not-login-redirect":!redirected,"header-visible":await page.locator("header:visible").count()>0};
   if(!redirected&&plan.checks.some(check=>!entry.checkResults[check]))entry.status="smoke-fail";
   if(entry.status==="smoke-fail"&&overflow&&!redirected)entry.proposal=validateRepair(await proposeRepair(entry));
   // Separate synthetic fixture recorded in this context; never mutate the real app.
   try{entry.seededChallenge=await runSeededChallenge(context,role.id,cycle)}catch{entry.seededChallenge={status:"blocked",reason:"Fixture could not be executed"}}
  }catch{entry.status="blocked";entry.reason="Browser or navigation failed; inspect local environment."}
  finally{
   // Closing the entire context finalizes all videos, including opened tabs and failed tests.
   if(page&&!page.isClosed())await page.screenshot({path:dir+"/"+role.id+"-final.png",timeout:5000}).catch(()=>{});
   let closed=false;
   if(context)try{await context.close();closed=true}catch{}
   if(closed){
    for(let i=0;i<captured.length;i++){
     const video=captured[i].video();if(!video)continue;
     const relative=role.id+"/"+recordingLabel(entry,i+1);
     try{await video.saveAs(dir+"/"+relative);const info=await stat(dir+"/"+relative);if(info.size>0)entry.recording.pages.push({file:relative,label:relative.split("/").at(-1),testerId:entry.id,feature:entry.feature,cycle,recordedResult:entry.status,bytes:info.size})}catch{}
    }
   }
   entry.recording.complete=closed&&captured.length>0&&entry.recording.pages.length===captured.length;
   if(!entry.recording.complete){entry.status="blocked";entry.recording.reason="Missing or incomplete browser video; test result cannot count as a pass."}
   entry.durationMs=Date.now()-start;report.push(entry);await writeFile(dir+"/report.json",JSON.stringify({runId,cycle,synthetic:true,results:report},null,2),{mode:0o600});}
 }
}finally{await browser.close()}
console.log(JSON.stringify({runId,roles:report.length,smokePass:report.filter(r=>r.status==="smoke-pass").length,smokeFail:report.filter(r=>r.status==="smoke-fail").length,blocked:report.filter(r=>r.status==="blocked").length,authRequired:report.filter(r=>r.status==="auth-required").length,publicSurfaceOnly:report.filter(r=>r.status==="public-surface-only").length,report:dir+"/report.json"}));
