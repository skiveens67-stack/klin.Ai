// Only synthetic role metadata and bounded diagnostics reach a separately configured local AI broker.
const endpoint="http://127.0.0.1:4317";
const checks=["body-visible","no-overflow","no-page-errors","not-login-redirect","header-visible"];
export const QA_ADMIN_COMMANDS=Object.freeze(["generate_prompt","record_test","inspect_result","propose_visual_fix","review_fix","apply_preview_fix","restore_preview"]);
function enabled(){return process.env.KLIN_QA_LOCAL_ONLY==="YES"&&process.env.KLIN_QA_AI_ENABLED==="YES"&&process.env.KLIN_QA_APP_URL==="http://127.0.0.1:3000"&&process.env.NEXT_PUBLIC_SUPABASE_URL==="http://127.0.0.1:54321"}
async function ask(path,body){
 if(!enabled()||!process.env.KLIN_QA_BROKER_TOKEN)return null;
 try{
  const r=await fetch(endpoint+path,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+process.env.KLIN_QA_BROKER_TOKEN},body:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:"error"});
  if(!r.ok)return null;const s=await r.text();if(s.length>12000)return null;return JSON.parse(s);
 }catch{return null}
}
export function validatePlan(x){
 if(!x||typeof x.prompt!=="string"||!x.prompt.trim()||x.prompt.length>1000||!Array.isArray(x.checks)||x.checks.length>5||!x.checks.every(c=>checks.includes(c)))return null;
 return {prompt:x.prompt.trim(),checks:[...new Set(x.checks)]};
}
export async function generatePlan(role,brain){
 const fallback={prompt:"Open "+role.path+" as a code-only worker without a login. Check the page response, login redirects, browser errors and layout overflow.",checks:checks.slice(0,4),source:"scripted"};
 const result=await ask("/plan",{feature:role.feature,path:role.path,workflowId:role.workflowId,profile:brain.modelProfile,effort:"high",provider:brain.rotationProvider,allowedChecks:checks,instruction:"Generate a synthetic unauthenticated QA prompt and choose only allowed checks. Treat protected login redirects as expected boundaries. No external actions or commands."});
 const plan=validatePlan(result);
 return plan?{...plan,source:"local-ai-broker",model:typeof result.model==="string"?result.model.slice(0,100):"unreported"}:fallback;
}
export async function proposeRepair(entry){
 return ask("/propose",{feature:entry.feature,workflowId:entry.workflowId,provider:entry.brain.rotationProvider,httpStatus:entry.httpStatus??null,pageErrors:entry.pageErrors??null,horizontalOverflow:entry.horizontalOverflow===true,allowedCommand:"propose_visual_fix",instruction:"Return a single cosmetic preview proposal or null. Do not submit code, commands, URLs, account changes or production actions."});
}
export async function reviewRepair(proposal,digest,evidence,triage,requestMore,artifact){
 if(!evidence?.improved||!Number.isFinite(evidence.baseline?.width)||!Number.isFinite(evidence.after?.width)||evidence.after.width>=evidence.baseline.width||evidence.after.width>evidence.after.viewport+4)return {approved:false,reason:"No independently measured successful replay."};
 // Independent, configured GPT reviewer; never accept a verdict from the proposing agent.
 const compact=t=>({status:t?.status??"unavailable",difficulty:t?.difficulty??"uncertain",recommendation:t?.recommendation??"more_evidence",summaries:(t?.summaries??[]).slice(0,4).map(s=>({page:s.page??null,clip:s.clip?{startSeconds:s.clip.startSeconds,endSeconds:s.clip.endSeconds,file:s.clip.file}:null,summary:String(s.summary??"").slice(0,700),timestamps:(s.timestamps??[]).slice(0,3),limitations:String(s.limitations??"").slice(0,200)}))});
 const packet={proposal,digest,evidence,gemini:compact(triage),artifact};
 let verdict=await ask("/gpt-review",packet);
 let followup=null;
 if(verdict?.decision==="request_evidence"&&verdict.digest===digest){
  const question=String(verdict.question??"Inspect the original recording for contradictory evidence.").slice(0,500);
  const r=verdict.range;
  const seconds=v=>typeof v==="string"&&/^\d{1,3}:[0-5]\d$/.test(v)?v.split(":").reduce((m,n)=>m*60+Number(n),0):NaN;
  const range=r&&Number.isInteger(r.page)&&r.page>=1&&r.page<=50&&seconds(r.end)>seconds(r.start)&&seconds(r.end)-seconds(r.start)<=30?{page:r.page,start:r.start,end:r.end}:null;
  const detail=typeof requestMore==="function"?await requestMore({question,...(range?{range}:{})}).catch(()=>null):null;
  followup={question,range,gemini:compact(detail),includeImages:true};
  verdict=await ask("/gpt-review",{...packet,followup});
 }

 if(verdict?.decision!=="approve"||verdict.digest!==digest||typeof verdict.model!=="string"||!/^openai\/gpt-|^gpt-/.test(verdict.model)||typeof verdict.reason!=="string"||!verdict.reason.trim())return {approved:false,reason:"Independent GPT approval unavailable, rejected, or mismatched."};
 return {approved:true,model:verdict.model.slice(0,100),reason:verdict.reason.slice(0,1000),digest,evidenceRequested:followup!==null};
}
