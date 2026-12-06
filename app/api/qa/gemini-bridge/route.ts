import {NextResponse} from "next/server";
import {verifyQaWorkflow} from "@/lib/qa-workflow-identity";
import {validateQaBridgeInput,validateQaBridgeOutput,QA_CHECKS} from "@/lib/qa-gemini-bridge";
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
  const hasBug=job.evidence?.status==="smoke-fail"||job.evidence?.fixtureDetected===true;
  const instruction=job.stage==="plan"?"Choose read-only checks from the supplied list. Return {prompt:string,checks:string[]}.":"Analyze the measured synthetic evidence only. Return {summary:string,nextCheck:string,proposal:string|null}. If an observed route failure or planted defect exists, propose a specific bounded investigation or repair in plain text. Clearly distinguish planted defects from real product bugs; no claim of a repair or full feature success.";
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":key},body:JSON.stringify({systemInstruction:{parts:[{text:instruction+" Return JSON only. No tool calls, credentials, code execution, external actions or arbitrary instructions."}]},contents:[{role:"user",parts:[{text:JSON.stringify({workerId:role.id,feature:role.feature,path:role.path,allowedChecks:QA_CHECKS,evidence:job.evidence,scope:"isolated read-only route and planted fixture QA"})}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:768,temperature:0}}),signal:AbortSignal.timeout(15000),redirect:"error",cache:"no-store"});
  if(!r.ok)return reply({error:"Gemini provider unavailable."},r.status===429?429:502);
  const data=await r.json(),c=data.candidates?.[0];if(data.promptFeedback?.blockReason||c?.finishReason!=="STOP")return reply({error:"Gemini did not complete."},502);
  const raw=c.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text??"").join("").trim();
  if(!raw||raw.length>6000)return reply({error:"Invalid Gemini output."},502);
  const result=validateQaBridgeOutput(job.stage,JSON.parse(raw),hasBug);if(!result)return reply({error:"Invalid Gemini output."},502);
  const saved=await db.from("klin_qa_gemini_calls").update({completed_at:new Date().toISOString(),result}).eq("day_utc",claim.data.day_utc).eq("worker_id",job.workerId).eq("stage",job.stage).eq("run_id",identity.runId).select("worker_id").single();
  if(saved.error||!saved.data)return reply({error:"Could not persist QA result."},503);
  return reply({result,model,scope:"advisory synthetic QA only"});
 }catch{return reply({error:"QA Gemini bridge unavailable."},503);}
}
