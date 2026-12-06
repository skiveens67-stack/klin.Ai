// Explicitly opt in only after provider privacy, quota, and billing review.
// No credential values are stored in source; no automatic paid fallback.
export type AlternateBrain={apiKey:string;model:string;provider:string;endpoint:string};
export function alternateBrains(env:NodeJS.ProcessEnv=process.env):AlternateBrain[]{
 if(env.KLIN_ALTERNATE_BRAINS_ENABLED!=="true")return [];
 const out:AlternateBrain[]=[];
 const key=(v:string|undefined)=>{const s=v?.trim();return s&&s.length>=20&&s.length<=512&&!/\s/.test(s)?s:null};
 const model=(v:string|undefined)=>{const s=v?.trim();return s&&/^[a-zA-Z0-9@._:/-]{1,150}$/.test(s)?s:null};
 const groq=key(env.GROQ_API_KEY),gm=model(env.KLIN_GROQ_MODEL);
 if(env.KLIN_GROQ_FREE_PLAN_VERIFIED==="true"&&groq&&gm)out.push({apiKey:groq,model:gm,provider:"groq",endpoint:"https://api.groq.com/openai/v1/chat/completions"});
 const or=key(env.OPENROUTER_API_KEY);
 if(env.KLIN_OPENROUTER_FREE_PLAN_VERIFIED==="true"&&or)out.push({apiKey:or,model:"openrouter/free",provider:"openrouter",endpoint:"https://openrouter.ai/api/v1/chat/completions"});
 const cf=key(env.KLIN_CLOUDFLARE_CHAT_TOKEN),account=env.CLOUDFLARE_ACCOUNT_ID?.trim(),cm=model(env.KLIN_CLOUDFLARE_CHAT_MODEL);
 if(env.KLIN_CLOUDFLARE_FREE_PLAN_VERIFIED==="true"&&cf&&account&&/^[a-f0-9]{32}$/i.test(account)&&cm?.startsWith("@cf/"))out.push({apiKey:cf,model:cm,provider:"cloudflare",endpoint:"https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/v1/chat/completions"});
 return out;
}
export function capacityFallbackStatus(status:number){return status===429||status===503;}
// Targets are not measurements. A validated ceiling must be supplied independently.
export function trafficPolicy(active:number,target:5000000|50000000,validatedCeiling:number|null){
 if(!Number.isSafeInteger(active)||active<0||validatedCeiling===null||!Number.isSafeInteger(validatedCeiling)||validatedCeiling<1)return {mode:"unverified" as const,slowdown:null,ceiling:null};
 const ceiling=Math.min(target,validatedCeiling),requested=target===5000000?4500000:47500000;
 const slowdown=Math.min(requested,Math.max(1,Math.floor(ceiling*(target===5000000?0.9:0.95))));
 return {mode:active>=ceiling?"pause" as const:active>=slowdown?"slow" as const:"normal" as const,slowdown,ceiling};
}

// Proposed reserved membership shares (basis points), not measured capacity.
// Enterprise is a custom-quote tier; equal-priced memberships receive equal shares.
export const MEMBERSHIP_CAPACITY_SHARES={enterprise:2100,business:1700,ultimate:1300,merchant_enterprise:1000,developer:1000,studio_pro:800,family_fortress:600,galaxy:500,pro:400,creator:300,plus:200,free:100} as const;
export function membershipTarget(plan:keyof typeof MEMBERSHIP_CAPACITY_SHARES,target:5000000|50000000){
 return target*MEMBERSHIP_CAPACITY_SHARES[plan]/10000;
}
