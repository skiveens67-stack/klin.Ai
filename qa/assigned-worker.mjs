// One bounded authenticated job per assigned local identity. No arbitrary commands, hosted requests, or paid actions.
import {mkdir,stat,copyFile} from "node:fs/promises";
import {join} from "node:path";
import {proposeRepair} from "./agent-brain.mjs";
import {getGeminiWorker} from "./gemini-worker.mjs";
import {qaRoute} from "./tool-routing.mjs";
import {validateRepair} from "./repair-policy.mjs";
import {runSeededChallenge} from "./seeded-challenges.mjs";
import {spawnSync} from "node:child_process";
const origins=new Set(["http://localhost:3000","http://127.0.0.1:3000","http://127.0.0.1:54321"]);
export const TASK="QA assignment: inspect your registered feature route and report observed results. No external actions.";
export const resultText=r=>[r.worker+" — "+r.feature,"Scope: authenticated local route smoke; not full feature execution.", "Status: "+r.status,"HTTP: "+(r.httpStatus??"unknown")+"; browser errors: "+(r.pageErrors??"unknown")+"; overflow: "+String(r.overflow??"unknown"),"Plan: "+r.planSource+"; recording: "+(r.recordingVerified?"verified":"missing"),"Gemini analysis: "+(r.aiAnalysis?r.aiAnalysis.summary:"not available"),"Suggested next check (advisory): "+(r.aiAnalysis?.nextCheck??"none"),"Gemini proposal (review only): "+(r.aiAnalysis?.proposal??"none"),"Repair: "+(r.proposal?"candidate only; independent approval required":"none"),"Fixture: "+(r.challenge?.detected===true?"seeded defect detected":r.challenge?.difficulty==="clean"?"clean control":"not verified")].join("\n").slice(0,2000);
export async function assignedJob(browser,{role,cookie,root},env=process.env){
 if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.KLIN_QA_APP_URL!=="http://127.0.0.1:3000"||env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||!/^qa-(0[1-9]|[1-5][0-9])$/.test(role.id)||!/^\/(?!\/)[a-z0-9/?=&_-]*$/i.test(role.path))throw Error("Local assigned job only");
 const folder=join(root,role.id,"assignment");await mkdir(folder,{recursive:true,mode:0o700});
 const r={worker:role.id,feature:role.feature,status:"blocked",planSource:"scripted",recordingVerified:false,scope:"authenticated local route smoke and seeded fixture; no real provider actions",proposal:null};
 const started=Date.now();let context,page;const videos=[];
 try{
  const brain=qaRoute(role,0),plan=await getGeminiWorker().plan(role)??{prompt:"Run the registered local route checks.",checks:["body-visible","no-overflow","no-page-errors"],source:"scripted-no-gemini"};
  r.planSource=plan.source;r.planModel=plan.model??null;
  context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",recordVideo:{dir:folder,size:{width:390,height:844}}});
  await context.route("**/*",route=>{const u=new URL(route.request().url());return origins.has(u.origin)||["blob:","data:"].includes(u.protocol)?route.continue():route.abort();});
  await context.addCookies(cookie.split("; ").filter(Boolean).map(c=>{const i=c.indexOf("=");return {name:c.slice(0,i),value:decodeURIComponent(c.slice(i+1)),url:"http://localhost:3000",httpOnly:true,sameSite:"Lax"};}));
  let errors=0;context.on("page",p=>{videos.push(p.video());p.on("pageerror",()=>errors++);});
  page=await context.newPage();const nav=await page.goto("http://localhost:3000"+role.path,{waitUntil:"domcontentloaded",timeout:20000});await page.waitForTimeout(500);
  const visible=Boolean((await page.locator("body").innerText({timeout:5000})).trim());
  r.httpStatus=nav?.status()??null;r.overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+4);r.pageErrors=errors;
  const route=new URL(page.url()).pathname,redirected=route==="/login"&&!["/login","/signup"].includes(role.path),gate=route==="/agreement";
  r.status=redirected?"auth-required":gate?"blocked":nav?.ok()&&visible&&!r.overflow&&!errors?"public-surface-only":"smoke-fail";
  r.checks={"body-visible":visible,"no-overflow":!r.overflow,"no-page-errors":errors===0,"not-login-redirect":!redirected,"header-visible":await page.locator("header:visible").count()>0};
  r.advisoryChecks=plan.checks.filter(k=>k==="header-visible"&&!r.checks[k]);
  if(r.status==="public-surface-only"&&plan.checks.some(k=>k!=="header-visible"&&!r.checks[k]))r.status="smoke-fail";
  await page.screenshot({path:join(folder,"route.png"),timeout:5000});
  try{r.challenge=await runSeededChallenge(context,role.id,0,env);}catch{r.challenge={status:"blocked"};}
  if(r.status==="smoke-fail"&&r.overflow&&!redirected&&!gate)r.proposal=validateRepair(await proposeRepair({feature:role.feature,workflowId:role.id,brain,httpStatus:r.httpStatus,pageErrors:r.pageErrors,horizontalOverflow:true}));
 }catch{r.status="blocked";r.reason="Assigned route or browser fixture unavailable";}
 finally{
  const paths=[];for(const v of videos){try{if(v)paths.push(await v.path());}catch{}}
  try{await context?.close();let verified=0;for(let i=0;i<paths.length;i++){const file=join(folder,"page-"+(i+1)+".webm");await copyFile(paths[i],file);const check=spawnSync("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file],{encoding:"utf8",timeout:10000});if(check.status===0&&Number(check.stdout)>0&&(await stat(file)).size>1024)verified++;}r.recordingVerified=videos.length>0&&verified===videos.length;}catch{}
  if(!r.recordingVerified)r.status="blocked";r.durationMs=Date.now()-started;
 }
 r.aiAnalysis=await getGeminiWorker().analyze(role,r);
 return r;
}
