// Verify only GitHub-signed, short-lived tokens for the exact isolated QA workflow.
import {createPublicKey,verify} from "node:crypto";
export const QA_AUDIENCE="klin-qa-gemini-bridge-v1";
const issuer="https://token.actions.githubusercontent.com";
const ref="refs/heads/chatgpt/paddle-sandbox-integration";
const workflow="skiveens67-stack/klin.Ai/.github/workflows/isolated-qa.yml@"+ref;
type Jwk={kid?:string;kty?:string;alg?:string;n?:string;e?:string;use?:string};
type Claims={iss?:string;aud?:string;exp?:number;nbf?:number;iat?:number;repository_id?:string;repository_owner_id?:string;repository?:string;ref?:string;workflow_ref?:string;event_name?:string;runner_environment?:string;run_id?:string;sha?:string};
export async function verifyQaWorkflow(token:string,fetcher:typeof fetch=fetch,now=Math.floor(Date.now()/1000)){
 try{
  if(token.length>12000)return null;
  const parts=token.split(".");if(parts.length!==3||parts.some(p=>!p||! /^[A-Za-z0-9_-]+$/.test(p)))return null;
  const header=JSON.parse(Buffer.from(parts[0],"base64url").toString()) as {alg?:string;kid?:string};
  if(header.alg!=="RS256"||typeof header.kid!=="string"||header.kid.length>200)return null;
  const claims=JSON.parse(Buffer.from(parts[1],"base64url").toString()) as Claims;
  if(claims.iss!==issuer||claims.aud!==QA_AUDIENCE||claims.repository_id!=="1457965737"||claims.repository_owner_id!=="338115841"||claims.repository!=="skiveens67-stack/klin.Ai"||claims.ref!==ref||claims.workflow_ref!==workflow||!["workflow_dispatch","push"].includes(claims.event_name??"")||claims.runner_environment!=="github-hosted"||! /^[0-9]{1,24}$/.test(claims.run_id??"")||! /^[0-9a-f]{40}$/.test(claims.sha??""))return null;
  if(typeof claims.iat!=="number"||typeof claims.nbf!=="number"||typeof claims.exp!=="number"||![claims.iat,claims.nbf,claims.exp].every(Number.isSafeInteger)||claims.iat>now+30||claims.nbf>now+30||claims.exp<=now||claims.exp-claims.iat>900||now-claims.iat>900)return null;
  const response=await fetcher(issuer+"/.well-known/jwks",{signal:AbortSignal.timeout(5000),redirect:"error",cache:"no-store"});if(!response.ok)return null;
  const jwks=await response.json() as {keys?:Jwk[]};const j=jwks.keys?.find(k=>k.kid===header.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig"));
  if(!j?.n||!j.e)return null;
  const key=createPublicKey({key:{kty:"RSA",n:j.n,e:j.e},format:"jwk"});
  return verify("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),key,Buffer.from(parts[2],"base64url"))?{runId:claims.run_id!,sha:claims.sha!}:null;
 }catch{return null;}
}
