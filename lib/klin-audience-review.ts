// Phase 29: evidence-based evaluation, not predicted popularity.
export const CRITERIA=["requirements","function","audience","platform","originality","accessibility","quality"] as const;
export const AUDIENCE_LENSES={youtube:["opening","storytelling","pacing","captions"],tiktok:["hook","vertical-format","readability","pacing"],instagram:["composition","branding","captions","format"],streaming:["interaction","readability","viewing-experience"],website:["task-completion","mobile","accessibility","speed"],app:["task-completion","mobile","accessibility","reliability"],game:["controls","gameplay","difficulty","replayability"],business:["clarity","branding","relevance","truthfulness"]} as const;
type Criterion=typeof CRITERIA[number];
type Evidence={id:string;kind:"executed-test"|"artifact-inspection"|"public-reference"|"simulated-review"|"consented-feedback";artifactHash:string;detail:string;observedAt:number;sourceUrl?:string};
type Finding={criterion:Criterion;result:"pass"|"fail"|"unknown"|"not-applicable";critical:boolean;evidenceIds:string[];reason:string};
const hash=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const bounded=(v:unknown,n:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=n;
export function assessAudienceReview(input:{artifactHash:string;platform:keyof typeof AUDIENCE_LENSES;evidence:Evidence[];findings:Finding[]},now:number){
 if(!input||!hash(input.artifactHash)||!Object.hasOwn(AUDIENCE_LENSES,input.platform)||!Number.isSafeInteger(now)||now<0||!Array.isArray(input.evidence)||input.evidence.length>100||!Array.isArray(input.findings)||input.findings.length!==CRITERIA.length)throw Error("Invalid review");
 const evidence=new Map<string,Evidence>();
 for(const e of input.evidence){if(!e||!bounded(e.id,128)||evidence.has(e.id)||e.artifactHash!==input.artifactHash||!bounded(e.detail,2000)||!Number.isSafeInteger(e.observedAt)||e.observedAt<0||e.observedAt>now||!["executed-test","artifact-inspection","public-reference","simulated-review","consented-feedback"].includes(e.kind))throw Error("Invalid evidence");
 if(e.kind==="public-reference"){let url:URL;try{url=new URL(e.sourceUrl??"")}catch{throw Error("Reference URL required")}if(url.protocol!=="https:"||url.username||url.password)throw Error("Invalid reference");}
 evidence.set(e.id,e);}
 const seen=new Set<Criterion>();let blocked=false,unknown=false,passed=0,applicable=0;
 for(const f of input.findings){if(!f||!CRITERIA.includes(f.criterion)||seen.has(f.criterion)||!["pass","fail","unknown","not-applicable"].includes(f.result)||typeof f.critical!=="boolean"||!bounded(f.reason,1000)||!Array.isArray(f.evidenceIds)||f.evidenceIds.length>20||f.evidenceIds.some(id=>!evidence.has(id)))throw Error("Invalid finding");seen.add(f.criterion);
 const proof=f.evidenceIds.map(id=>evidence.get(id)!);
 if(f.result==="not-applicable"&&(f.critical||["requirements","function","audience","quality"].includes(f.criterion)))throw Error("Required criterion cannot be skipped");
 if(f.result!=="not-applicable")applicable++;
 if(f.result==="pass"){if(!proof.some(e=>e.kind==="executed-test"||e.kind==="artifact-inspection"||e.kind==="consented-feedback"))throw Error("Simulated opinion alone is not verification");if(f.criterion==="function"&&!proof.some(e=>e.kind==="executed-test"))throw Error("Functional test required");if(f.criterion==="audience"&&!proof.some(e=>e.kind==="consented-feedback"))unknown=true;passed++;}
 if(f.result==="fail"&&f.critical)blocked=true;
 if(f.result==="unknown"||f.result==="fail")unknown=true;
 }
 return {status:blocked?"blocked":unknown?"needs-review":"review-passed",passed,applicable,artifactHash:input.artifactHash,lenses:AUDIENCE_LENSES[input.platform],simulatedEvidence:input.evidence.filter(e=>e.kind==="simulated-review").length,realAudienceEvidence:input.evidence.filter(e=>e.kind==="consented-feedback").length,popularityPrediction:null} as const;
}
