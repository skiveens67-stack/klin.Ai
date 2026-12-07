/** Evidence-only model registry. No network calls or credentials in this module.
 * A configured key is not evidence that any particular model works.
 */
export const CONNECTED_PROVIDER_CANDIDATES = ["gemini","cloudflare","groq","xai","nvidia","mistral","cohere","sambanova","hyperbolic","siliconflow","zai","reka","upstage","typhoon","gonka","kilo","openscale"] as const;
export type ConnectedProvider = typeof CONNECTED_PROVIDER_CANDIDATES[number];
export type BrainEvidence = {provider:ConnectedProvider;model:string;catalogVerified:boolean;responseVerified:boolean;quotaVerified:boolean;approved:boolean;accuracy:number;reasoning:number;coding:number;reliability:number;latencyMs:number;verifiedAt:string};
export type KlinMode = `v${1|2|3|4|5|6}-${"standard"|"ultra"|"ultra-smart"}` | `x1-${"standard"|"ultra"|"ultra-smart"}`;
const providers=new Set<string>(CONNECTED_PROVIDER_CANDIDATES);
const score=(x:BrainEvidence)=>.35*x.accuracy+.30*x.reasoning+.20*x.coding+.15*x.reliability;
const validScore=(n:number)=>Number.isFinite(n)&&n>=0&&n<=100;
export function rankConnectedBrains(evidence:readonly BrainEvidence[],configured:readonly string[],nowMs:number,maxAgeMs=7*86400000){
 if(!Number.isFinite(nowMs)||!Number.isFinite(maxAgeMs)||maxAgeMs<=0)throw Error("Invalid verification window");
 const available=new Set(configured.filter(p=>providers.has(p)));
 const counts=new Map<string,number>();
 for(const x of evidence){const key=x.provider+"\0"+x.model;counts.set(key,(counts.get(key)??0)+1)}
 return evidence.filter(x=>{
  const t=Date.parse(x.verifiedAt);
  return available.has(x.provider)&&typeof x.model==="string"&&x.model.length>0&&x.model.length<=200&&x.model===x.model.trim()&&counts.get(x.provider+"\0"+x.model)===1&&x.catalogVerified===true&&x.responseVerified===true&&x.quotaVerified===true&&x.approved===true&&[x.accuracy,x.reasoning,x.coding,x.reliability].every(validScore)&&Number.isFinite(x.latencyMs)&&x.latencyMs>=0&&Number.isFinite(t)&&t<=nowMs&&nowMs-t<=maxAgeMs;
 }).sort((a,b)=>score(b)-score(a)||a.latencyMs-b.latencyMs||(a.provider+"/"+a.model).localeCompare(b.provider+"/"+b.model));
}
/** Slots deliberately remain empty if fewer than 15 distinct brains qualify.
 * X1 receives a pool for bounded task-aware selection, not an unlimited fan-out.
 * V6 counts include the lead model. Execution still requires entitlement, quota,
 * spend, privacy, provider compatibility and per-request concurrency checks.
 */
export function planKlinModes(ranked:readonly BrainEvidence[]){
 const plan={} as Record<KlinMode,{brains:BrainEvidence[];ready:boolean;strategy:"single"|"ensemble"|"pool"}>;
 const variants=["standard","ultra","ultra-smart"] as const;
 for(let v=1;v<=5;v++)for(let i=0;i<3;i++){
  const brain=ranked[15-((v-1)*3+i+1)];
  plan[`v${v}-${variants[i]}` as KlinMode]={brains:brain?[brain]:[],ready:!!brain,strategy:"single"};
 }
 for(let i=0;i<3;i++){
  const required=i+3;
  plan[`v6-${variants[i]}`]={brains:ranked.length>=required?ranked.slice(0,required):[],ready:ranked.length>=required,strategy:"ensemble"};
  plan[`x1-${variants[i]}`]={brains:[...ranked],ready:ranked.length>0,strategy:"pool"};
 }
 return plan;
}
