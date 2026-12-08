import {NextResponse} from "next/server";
import {verifyQaWorkflow} from "@/lib/qa-workflow-identity";
import {validateQaBridgeInput,validateQaBridgeOutput,QA_CHECKS,qaResponseSchema,qaFailureCode} from "@/lib/qa-gemini-bridge";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {readLimitedJson} from "@/lib/request-security";
import roster from "@/qa/accounts.json";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
// Authentication-only preflight, no model call and no quota consumption.
export async function GET(req:Request){
 try{
  if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="chatgpt/paddle-sandbox-integration"||process.env.KLIN_QA_GEMINI_BRIDGE_ENABLED!=="YES")return reply({error:"QA bridge disabled."},503);
  const auth=req.headers.get("authorization")??"",identity=auth.startsWith("Bearer ")?await verifyQaWorkflow(auth.slice(7)):null;
  if(!identity||identity.sha!==process.env.VERCEL_GIT_COMMIT_SHA)return reply({error:"Authorized isolated QA workflow for this exact deployed commit required."},403);
  if(!process.env.GEMINI_API_KEY?.trim())return reply({error:"Gemini unavailable."},503);
  const quota=await createSupabaseAdminClient().from("klin_qa_gemini_calls").select("worker_id",{count:"exact",head:true}).eq("day_utc",new Date().toISOString().slice(0,10));
  if(quota.error||typeof quota.count!=="number")return reply({error:"QA quota unavailable."},503);
  return reply({ready:true,remaining:Math.max(0,118-quota.count),scope:"authentication and quota preflight; no provider call"});
 }catch{return reply({error:"QA bridge preflight unavailable."},503);}
}
export async function POST(req:Request){
 try{
  if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="chatgpt/paddle-sandbox-integration"||process.env.KLIN_QA_GEMINI_BRIDGE_ENABLED!=="YES")return reply({error:"QA bridge disabled."},503);
  const auth=req.headers.get("authorization")??"";
  const identity=auth.startsWith("Bearer ")?await verifyQaWorkflow(auth.slice(7)):null;
  if(!identity||identity.sha!==process.env.VERCEL_GIT_COMMIT_SHA)return reply({error:"Authorized isolated QA workflow for this exact deployed commit required."},403);
  const body=await readLimitedJson(req,4096);if(!body.ok)return reply({error:body.error},body.status);
  const job=validateQaBridgeInput(body.value);if(!job)return reply({error:"Invalid synthetic QA request."},400);
  const role=roster.find(r=>r.id===job.workerId);if(!role)return reply({error:"Unknown QA role."},400);
  const key=process.env.GEMINI_API_KEY?.trim(),model=process.env.KLIN_GEMINI_MODEL?.trim()||"gemini-3.5-flash-lite";
  if(!key||! /^gemini-[a-z0-9.-]+$/i.test(model))return reply({error:"Gemini unavailable."},503);
  // Database uniqueness is a global, atomic ceiling: 59 workers x 2 stages per UTC day.
  // Failed attempts consume a slot; no retry or fallback. No customer chats are read.
  const db=createSupabaseAdminClient();
  const claim=await db.from("klin_qa_gemini_calls").insert({worker_id:job.workerId,stage:job.stage,run_id:identity.runId}).select("day_utc").single();
  if(claim.error||!claim.data)return reply({error:claim.error?.code==="23505"?"Daily worker stage limit reached.":"QA quota storage unavailable."},claim.error?.code==="23505"?429:503);
  const claimedDay=claim.data.day_utc;
  const fail=async(code:string,status=502)=>{
   const saved=await db.from("klin_qa_gemini_calls").update({result:{errorCode:code}}).eq("day_utc",claimedDay).eq("worker_id",job.workerId).eq("stage",job.stage).eq("run_id",identity.runId).is("completed_at",null).select("worker_id").single();
   if(saved.error||!saved.data)return reply({error:"QA failure evidence unavailable.",code:"failure-storage"},503);
   return reply({error:"Gemini did not produce a usable QA result.",code},status);
  };
  // Seeded practice defects are not product repair candidates.
  const hasBug=job.evidence?.status==="smoke-fail";
  const instruction=job.stage==="plan"?"Choose 1 to 5 read-only checks from the supplied list. Return a concise prompt under 300 characters. Header presence is advisory unless explicitly required.":"Analyze measured synthetic evidence only. Summary under 280 characters, nextCheck under 150, proposal under 240 or null. The planted fixture is an independent practice page, NOT the assigned feature route. Never attribute a fixture defect to the product. A missing generic HTML header is advisory, not a proven bug. Provide a proposal only for a measured assigned-route smoke failure, never solely for a planted practice defect. Proposals are investigation suggestions, not verified repairs.";
  let r:Response;
  try{r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":key},body:JSON.stringify({systemInstruction:{parts:[{text:instruction+" Return JSON only. No tools, secrets, code execution or external actions."}]},contents:[{role:"user",parts:[{text:JSON.stringify({workerId:role.id,feature:role.feature,path:role.path,allowedChecks:QA_CHECKS,evidence:job.evidence,scope:"isolated read-only route and separate planted fixture QA"})}]}],generationConfig:{responseMimeType:"application/json",responseJsonSchema:qaResponseSchema(job.stage),maxOutputTokens:768,temperature:0}}),signal:AbortSignal.timeout(15000),redirect:"error",cache:"no-store"});}catch{return await fail("provider-network");}
  if(!r.ok)return await fail(qaFailureCode(r.status),r.status===429?429:502);
  let data;try{data=await r.json();}catch{return await fail("provider-invalid-json");}
  const c=data.candidates?.[0];if(data.promptFeedback?.blockReason||c?.finishReason!=="STOP")return await fail(qaFailureCode(200,c?.finishReason,Boolean(data.promptFeedback?.blockReason)));
  const raw=c.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text??"").join("").trim();
  if(!raw||raw.length>6000)return await fail("invalid-output");
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return await fail("invalid-output-json");}
  const result=validateQaBridgeOutput(job.stage,parsed,hasBug);if(!result)return await fail("invalid-output-schema");
  const saved=await db.from("klin_qa_gemini_calls").update({completed_at:new Date().toISOString(),result}).eq("day_utc",claimedDay).eq("worker_id",job.workerId).eq("stage",job.stage).eq("run_id",identity.runId).select("worker_id").single();
  if(saved.error||!saved.data)return reply({error:"Could not persist QA result."},503);
  return reply({result,model,scope:"advisory synthetic QA only"});
 }catch{return reply({error:"QA Gemini bridge unavailable."},503);}
}
