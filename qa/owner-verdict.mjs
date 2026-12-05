// Owner-only signed revocation overlay. Original review.json is never rewritten.
// The private Ed25519 key stays with the owner, outside the QA runtime.
import {createHash,createPublicKey,verify} from "node:crypto";
import {readFile,mkdir,writeFile} from "node:fs/promises";
export const verdictDigest=d=>createHash("sha256").update(JSON.stringify(d)).digest("hex");
export function revocationPayload({runId,testerId,originalDigest,reason,issuedAt}){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(runId??"")||!/^qa-(0[1-9]|[1-4][0-9]|50)$/.test(testerId??"")||! /^[a-f0-9]{64}$/.test(originalDigest??"")||typeof reason!=="string"||!reason.trim()||reason.length>1000||!Number.isFinite(Date.parse(issuedAt)))throw Error("Invalid owner revocation");
 return JSON.stringify({version:1,action:"revoke",runId,testerId,originalDigest,reason,issuedAt});
}
export function verifyRevocation(record,decision,publicKey,runId){
 try{
  if(record.runId!==runId||record.testerId!==decision.testerId||record.originalDigest!==verdictDigest(decision)||!["YES","NO"].includes(decision.decision)||typeof record.signature!=="string"||!publicKey)return false;
  const key=createPublicKey(publicKey);
  if(key.asymmetricKeyType!=="ed25519")return false;
  const signature=Buffer.from(record.signature,"base64");
  return signature.length===64&&verify(null,Buffer.from(revocationPayload(record)),key,signature);
 }catch{return false}
}
export async function recordRevocation(dir,record,publicKey){
 const report=JSON.parse(await readFile(dir+"/review.json","utf8"));
 const original=report.decisions.find(d=>d.testerId===record.testerId);
 if(!report.synthetic||!original||!verifyRevocation(record,original,publicKey,report.runId))throw Error("Valid owner signature required");
 await mkdir(dir+"/owner-revocations",{recursive:true,mode:0o700});
 await writeFile(dir+"/owner-revocations/"+record.testerId+".json",JSON.stringify(record,null,2),{flag:"wx",mode:0o600});
 return {originalDecision:original.decision,effectiveDecision:"REVOKED"};
}
export async function effectiveVerdict(dir,decision,publicKey,runId){
 try{
  const record=JSON.parse(await readFile(dir+"/owner-revocations/"+decision.testerId+".json","utf8"));
  if(verifyRevocation(record,decision,publicKey,runId))return {...decision,originalDecision:decision.decision,decision:"REVOKED",ownerRevocation:{reason:record.reason,issuedAt:record.issuedAt}};
  return {...decision,originalDecision:decision.decision,decision:"BLOCKED",reason:"Invalid revocation record; fail closed"};
 }catch(e){if(e.code==="ENOENT")return decision;return {...decision,originalDecision:decision.decision,decision:"BLOCKED",reason:"Revocation state unavailable"}}
}
