// Preview-only admin commands: no arbitrary shell, JS, filesystem paths, or production privileges.
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {reviewRepair} from "./agent-brain.mjs";
import {videoTriage} from "./video-triage.mjs";
const targets=Object.freeze({
 ".klin-live-call":{"padding-inline":[12,16,20,24],"gap":[8,12,16]},
 ".klin-live-transcript":{"font-size":[14,15,16,17],"padding":[8,12,16],"max-width":[280,320,360]},
 ".klin-live-control":{"min-height":[44,48,56,64],"gap":[4,6,8]}
});
export function validateRepair(p){
 if(!p||typeof p!=="object"||p.command!=="propose_visual_fix"||!Object.hasOwn(targets,p.selector)||!Object.hasOwn(targets[p.selector],p.property)||!targets[p.selector][p.property].includes(p.value))return null;
 return {command:p.command,selector:p.selector,property:p.property,value:p.value};
}
export function proposalDigest(p){return createHash("sha256").update(JSON.stringify(p)).digest("hex")}
export async function attemptPreviewRepair(page,entry,dir){
 if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.KLIN_QA_REPAIR_ENABLED!=="YES"||process.env.KLIN_QA_AI_ENABLED!=="YES")return {status:"disabled"};
 if(!entry.horizontalOverflow||!page.url().startsWith("http://127.0.0.1:3000/"))return {status:"not-eligible"};
 const p=validateRepair(entry.proposal);
 if(!p)return {status:"rejected",reason:"No valid allowlisted repair proposal"};
 const digest=proposalDigest(p);
 if(!await page.locator(p.selector).count())return {status:"rejected",proposal:p,reason:"Target not present"};
 // Original app source is never modified. Save baseline evidence before inserting a candidate style.
 const folder=dir+"/"+entry.id+"/repair";
 await mkdir(folder,{recursive:true,mode:0o700});
 const baseline=await page.evaluate(({selector,property})=>({width:document.documentElement.scrollWidth,viewport:innerWidth,values:Array.from(document.querySelectorAll(selector)).map(e=>getComputedStyle(e).getPropertyValue(property))}),p);
 await writeFile(folder+"/before.json",JSON.stringify({proposal:p,baseline,digest},null,2),{mode:0o600});
 await page.screenshot({path:folder+"/before.png"});
 let style;
 try{
  const css=p.selector+"{"+p.property+":"+p.value+"px!important}";
  style=await page.addStyleTag({content:css});
  const after=await page.evaluate(({selector,property})=>({width:document.documentElement.scrollWidth,viewport:innerWidth,values:Array.from(document.querySelectorAll(selector)).map(e=>getComputedStyle(e).getPropertyValue(property))}),p);
  await page.screenshot({path:folder+"/after.png"});
  const improved=after.width<=after.viewport+4&&after.width<baseline.width&&after.values.every(v=>v===p.value+"px");
  if(!improved)return {status:"rolled-back",proposal:p,baseline,after,decision:"NO",reason:"Actual preview test did not fix the measured overflow"};
  // Final independent GPT decision happens only AFTER the actual isolated replay.
  const evidence={baseline,after,improved,scope:"isolated browser CSS replay"};
  const review=await reviewRepair(p,digest,evidence,entry.videoTriage,async question=>videoTriage(dir,entry,question),{runId:entry.runId,testerId:entry.id});
  if(!review.approved)return {status:"rolled-back",proposal:p,review,baseline,after,decision:"NO"};
  await writeFile(folder+"/candidate.css",css+"\n",{mode:0o600});
  return {status:"preview-verified",decision:"YES",proposal:p,review,baseline,after,candidate:entry.id+"/repair/candidate.css",scope:"browser preview only; source not changed"};
 }finally{
  if(style)await style.evaluate(e=>e.remove()).catch(()=>{});
 }
}
