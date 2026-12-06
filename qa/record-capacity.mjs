// Real browser recording of the synthetic model dashboard, not actual worker or customer sessions.
import {chromium} from "playwright";
import {mkdtemp,chmod,writeFile,stat,copyFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {simulate} from "./nightly-virtual-load.mjs";
const preflight=process.argv.includes("--preflight");
for(const command of ["ffprobe","ffmpeg"]){if(spawnSync(command,["-version"],{stdio:"ignore",timeout:5000}).status!==0)throw Error(command+" required; no unrecorded test permitted");}
const root=resolve(process.env.KLIN_QA_PRIVATE_EVIDENCE_ROOT||tmpdir());
const folder=await mkdtemp(join(root,"klin-capacity-"));await chmod(folder,0o700);
let browser,context,video,report,failed;
const html=`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{background:#071429;color:#eef6ff;font:22px system-ui;padding:32px}h1{font-size:36px;margin:0 0 14px}p{margin:12px 0}.cyan{color:#79d7ee}pre{font:24px/1.5 monospace;white-space:pre-wrap}footer{font-size:18px;color:#acc3df}</style><h1>Klin offline capacity model</h1><p class="cyan">Synthetic workload only — no real accounts, chat traffic or email</p><pre id="metrics">Recording starting before test</pre><footer>Recorded browser dashboard. Not individual tester screen footage.</footer>`;
try{
 browser=await chromium.launch({headless:true});
 context=await browser.newContext({offline:true,serviceWorkers:"block",viewport:{width:960,height:540},recordVideo:{dir:folder,size:{width:960,height:540}}});
 await context.route("**/*",r=>r.abort());
 const page=await context.newPage();video=page.video();if(!video)throw Error("Recorder unavailable");
 await page.setContent(html,{waitUntil:"domcontentloaded"});
 await sleep(1000);
 if(preflight){await page.locator("#metrics").evaluate(e=>{e.textContent="Recording preflight only — no capacity test";});await sleep(3000);}
 else{
 report=await simulate({paced:true,onSample:async s=>{
  const text=["Elapsed: "+s.second+" / 300 seconds","Virtual users active: "+s.activeVirtualUsers.toLocaleString("en-US"),"Created: "+s.created.toLocaleString("en-US")+"   Expired: "+s.expired.toLocaleString("en-US"),"Modeled processed: "+s.servedTotal.toLocaleString("en-US")+"   Rejected: "+s.rejectedTotal.toLocaleString("en-US"),"Queue: "+s.modelQueue+" / 2000","Safety: "+(s.criticalStop?"EMERGENCY STOP — RECOVERY MONITORING":"Level "+s.level)].join("\n");
  await page.locator("#metrics").evaluate((e,v)=>{e.textContent=v;},text,{timeout:2000});
 }});
 if(!report.invariantsPassed||report.simulationElapsedMs<300000)throw Error("Incomplete five-minute model");
 await sleep(1000);
 }
}catch(e){failed=e;}
const path=join(folder,"capacity-console.webm");
// Local Playwright video is finalized when context closes. Resolve its path before
// closing the transport, then copy the finished file instead of calling saveAs on a closed browser.
let original;
if(video){try{original=await video.path();}catch(e){failed??=e;}}
try{await context?.close();}catch(e){failed??=e;}
if(original){try{await copyFile(original,path);await chmod(path,0o600);}catch(e){failed??=e;}}
try{await browser?.close();}catch(e){failed??=e;}
if(failed)throw failed;
const bytes=(await stat(path)).size;
const probe=spawnSync("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",path],{encoding:"utf8",timeout:15000});
const duration=Number(probe.stdout?.trim());if(probe.status!==0||!Number.isFinite(duration)||duration<(preflight?3:300)||bytes<1024)throw Error("Recording duration or format invalid");
const decode=spawnSync("ffmpeg",["-v","error","-xerror","-i",path,"-map","0:v:0","-f","null","-"],{stdio:"ignore",timeout:90000});if(decode.status!==0)throw Error("Recording decode verification failed");
const summary={scope:"recorded offline browser dashboard; no tester footage",preflight,recordingVerified:true,videoDurationSeconds:duration,recordingBytes:bytes,delivery:"local private directory only",...(report?{report}: {})};
await writeFile(join(folder,"report.json"),JSON.stringify(summary,null,2),{mode:0o600});
console.log("KLIN_RECORDING_SUMMARY="+JSON.stringify({scope:summary.scope,preflight,recordingVerified:true,videoDurationSeconds:duration,recordingBytes:bytes,delivery:summary.delivery,actualKlinCapacity:"unknown",virtualUsers:report?.virtualUsers,criticalStop:report?.criticalStop,modelRejected:report?.modelRejected,modelRecovered:report?.modelRecovered,remainingVirtualUsers:report?.remainingVirtualUsers,simulationElapsedMs:report?.simulationElapsedMs}));
console.log("Private local evidence directory: "+folder);
