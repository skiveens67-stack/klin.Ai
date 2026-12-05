// Produce a private, sanitized handoff. No raw prompts, recordings, account IDs, emails or tokens.
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
export function buildHandoff(auth,report,review){
 const accounts=Array.isArray(auth?.accounts)?auth.accounts:[];
 const tests=Array.isArray(report?.results)?report.results:[];
 const decisions=Array.isArray(review?.decisions)?review.decisions:[];
 const allowedStatus=new Set(["authenticated","blocked","smoke-pass","smoke-fail","public-surface-only","auth-required","partial-pass","failed"]);
 const status=v=>allowedStatus.has(v)?v:"unknown";
 return {kind:"Klin QA report",synthetic:true,runId:typeof report?.runId==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(report.runId)?report.runId:null,workers:tests.filter(t=>/^qa-(0[1-9]|[1-5][0-9])$/.test(t.id)).map(t=>({testerId:t.id,status:status(t.status),recordingComplete:t.recording?.complete===true,challengeDetected:t.seededChallenge?.detected===true,challengeFalsePositive:t.seededChallenge?.falsePositive===true})),authenticated:accounts.filter(a=>a.status==="authenticated").length,chatTestPassed:accounts.filter(a=>a.chat?.status==="passed"&&a.chat?.actualAssistantReply===true&&a.chat?.recordingComplete===true).length,chatTestAttempted:accounts.filter(a=>a.chat).length,authAttempted:accounts.length,imageLimitStatus:status(auth?.imageLimits?.status),imageChecks:Object.fromEntries(["sharedProviderLimit","ownKeyLimit","otherUserAllowanceUnchanged"].map(k=>[k,auth?.imageLimits?.checks?.[k]===true])),builtinRenderer:"metering-not-verified",cleanupComplete:auth?.cleanup?.status==="complete",decisions:decisions.filter(d=>/^qa-(0[1-9]|[1-5][0-9])$/.test(d.testerId)&&["YES","NO"].includes(d.decision)).map(d=>({testerId:d.testerId,decision:d.decision,digest:createHash("sha256").update(JSON.stringify(d)).digest("hex")})),reviewed:decisions.length,approved:decisions.filter(d=>d.decision==="YES").length,delivery:"local-file-only"};
}
export async function writeHandoff(runId){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(runId??""))throw Error("Invalid QA run ID");
 const dir="qa-artifacts/"+runId;
 const get=async name=>{try{return JSON.parse(await readFile(dir+"/"+name,"utf8"))}catch{return null}};
 const result=buildHandoff(await get("authenticated-fixtures.json"),await get("report.json"),await get("review.json"));
 await writeFile(dir+"/chatgpt-handoff.json",JSON.stringify(result,null,2),{mode:0o600});
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href)await writeHandoff(process.env.KLIN_QA_RUN_ID);
