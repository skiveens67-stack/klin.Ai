// Dedicated sequential reviewer: 50 decision slots, each at least five minutes.
// A slot is an elapsed-time gate, not a claim that GPT reasons continuously for five minutes.
import {readFile,writeFile,mkdir,stat} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {performance} from "node:perf_hooks";
import {videoTriage} from "./video-triage.mjs";
import {attemptPreviewRepair,validateRepair} from "./repair-policy.mjs";
const app="http://127.0.0.1:3000",local="http://127.0.0.1:54321";
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.KLIN_QA_APP_URL!==app||process.env.NEXT_PUBLIC_SUPABASE_URL!==local)throw Error("Local QA only");
const id=process.env.KLIN_QA_RUN_ID;
if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(id??""))throw Error("Invalid run ID");
const dir="qa-artifacts/"+id;
const report=JSON.parse(await readFile(dir+"/report.json","utf8"));
const roles=JSON.parse(await readFile(new URL("./accounts.json",import.meta.url),"utf8"));
const roleMap=new Map(roles.map(r=>[r.id,r]));
if(report.runId!==id||report.synthetic!==true||report.results.length!==50||new Set(report.results.map(e=>e.id)).size!==50||report.results.some(e=>!roleMap.has(e.id)||roleMap.get(e.workflowId)?.path!==e.path))throw Error("Incomplete or mismatched test batch");
const {chromium}=await import("playwright"),browser=await chromium.launch({headless:true}),decisions=[];
try{
 for(const entry of report.results){
  const start=performance.now(),startedAt=new Date().toISOString();
  let verdict={decision:"NO",reason:"No independently testable, recorded repair proposal."},context,page;
  const triage=await videoTriage(dir,entry).catch(()=>({status:"unavailable",recommendation:"more_evidence"}));
  entry.videoTriage=triage;
  try{
   if(entry.recording?.complete&&entry.status==="smoke-fail"&&validateRepair(entry.proposal)){
    await mkdir(dir+"/"+entry.id+"/review",{recursive:true,mode:0o700});
    context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,recordVideo:{dir:dir+"/"+entry.id+"/review",size:{width:390,height:844}}});
    await context.route("**/*",r=>{const u=r.request().url();return u.startsWith(app+"/")||u.startsWith(local+"/")||/^(blob|data):/.test(u)?r.continue():r.abort()});
    page=await context.newPage();
    await page.goto(app+entry.path,{waitUntil:"domcontentloaded",timeout:20000});
    await page.waitForTimeout(1000);
    if(!page.url().startsWith(app+"/")||new URL(page.url()).pathname!==new URL(app+entry.path).pathname)throw Error("Review did not reach assigned test route");
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+4);
    if(!overflow)verdict={decision:"NO",reason:"Original defect not reproduced independently."};
    else{
     const result=await attemptPreviewRepair(page,{...entry,horizontalOverflow:overflow},dir);
     verdict={...result,decision:result.status==="preview-verified"&&result.review?.approved===true?"YES":"NO"};
    }
   }
  }catch{verdict={decision:"NO",reason:"Independent replay failed or was blocked."}}
  finally{
   if(context){
    try{const video=page?.video();await context.close();if(!video)throw Error("Missing replay recording");const path=entry.id+"/review/replay.webm";await video.saveAs(dir+"/"+path);if(!(await stat(dir+"/"+path)).size)throw Error("Empty recording");verdict.replayVideo=path}
    catch{verdict={...verdict,decision:"NO",reason:"Independent replay recording incomplete."}}
   }
  }
  // Never publish a final decision earlier than five minutes after this slot starts.
  await delay(Math.max(0,Math.ceil(300000-(performance.now()-start))));
  decisions.push({geminiTriage:triage,testerId:entry.id,workflowId:entry.workflowId,startedAt,finishedAt:new Date().toISOString(),elapsedMs:Math.floor(performance.now()-start),...verdict});
  await writeFile(dir+"/review.json",JSON.stringify({runId:id,synthetic:true,complete:decisions.length===50,decisions},null,2),{mode:0o600});
 }
}finally{await browser.close()}
console.log(JSON.stringify({runId:id,reviewed:decisions.length,approved:decisions.filter(d=>d.decision==="YES").length,review:dir+"/review.json"}));
