// Server-side Workers AI adapter. Disabled until dedicated credentials, safety and spend controls are approved.
export const FLUX_MODEL="@cf/black-forest-labs/flux-1-schnell";
const GUARD_MODEL="@cf/meta/llama-guard-3-8b";
type Config={account:string;token:string};
export function cloudflareImageConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 const account=env.CLOUDFLARE_ACCOUNT_ID?.trim(),token=env.CLOUDFLARE_AI_TOKEN?.trim();
 return env.KLIN_CLOUDFLARE_IMAGE_ENABLED==="true"&&env.KLIN_CLOUDFLARE_BUDGET_APPROVED==="true"&&env.KLIN_CLOUDFLARE_SAFETY_APPROVED==="true"&&account&&/^[a-f0-9]{32}$/i.test(account)&&token&&token.length>=20&&!/\s/.test(token)?{account,token}:null;
}
export function canFallbackImage(input:{kind:string;own:boolean;status:number;prompt:string}):boolean{
 return input.kind==="image"&&!input.own&&input.status===429&&input.prompt.trim().length>0&&input.prompt.length<=2048;
}
export async function generateCloudflareImage(prompt:string,config:Config,fetcher:typeof fetch=fetch):Promise<string|null>{
 if(!prompt.trim()||prompt.length>2048)return null;
 const run=async(model:string,body:unknown)=>fetcher("https://api.cloudflare.com/client/v4/accounts/"+config.account+"/ai/run/"+model,{method:"POST",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(45000),cache:"no-store",redirect:"error"});
 const guard=await run(GUARD_MODEL,{messages:[{role:"user",content:prompt}],max_tokens:32,temperature:0});
 if(!guard.ok)return null;
 const verdict=await guard.json() as {success?:boolean;result?:{response?:unknown}};
 if(verdict.success!==true||typeof verdict.result?.response!=="string"||verdict.result.response.trim().toLowerCase()!=="safe")return null;
 const image=await run(FLUX_MODEL,{prompt,steps:4});
 if(!image.ok)return null;
 const result=await image.json() as {success?:boolean;result?:{image?:unknown}};
 const value=result.result?.image;
 return result.success===true&&typeof value==="string"&&value.length>=16&&value.length<=34000000&&/^[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null;
}
