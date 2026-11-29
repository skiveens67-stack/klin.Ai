import "server-only";
type State={status:"not_configured"|"invalid_config"|"auth_rejected"|"project_unavailable"|"unavailable"|"connected";detail:string;targets?:number;enabledTargets?:number};
let cached:{at:number;value:State}|null=null;
export function unityConfigured(){return Boolean(process.env.UNITY_AUTH_HEADER&&process.env.UNITY_ORG_ID&&process.env.UNITY_PROJECT_ID);}
export async function unityStatus():Promise<State>{
 if(cached&&Date.now()-cached.at<60000)return cached.value;
 const result=await check();cached={at:Date.now(),value:result};return result;
}
async function check():Promise<State>{
 if(!unityConfigured())return {status:"not_configured",detail:"Unity credentials are missing."};
 const raw=process.env.UNITY_AUTH_HEADER!.trim().replace(/^Authorization:\s*/i,"");
 const authorization=/^Basic [A-Za-z0-9+/=]+$/i.test(raw)?raw:/^[A-Za-z0-9+/=]+$/.test(raw)?"Basic "+raw:null;
 const org=(process.env.UNITY_BUILD_ORG_ID||process.env.UNITY_ORG_ID)!.trim();
 const project=process.env.UNITY_PROJECT_ID!.trim();
 if(!authorization)return {status:"invalid_config",detail:"Use the complete Unity Basic authorization header."};
 if(!/^\d+$/.test(org))return {status:"invalid_config",detail:"Build Automation requires the numeric organization ID (orgFk). Set UNITY_BUILD_ORG_ID to that value; keep your existing organization ID."};
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(project))return {status:"invalid_config",detail:"Use the Unity project GUID, not an API key."};
 try{
 const r=await fetch("https://build-automation.services.api.unity.com/v2/orgs/"+encodeURIComponent(org)+"/projects/"+encodeURIComponent(project)+"/buildtargets?limit=50",{headers:{Authorization:authorization,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(12000),cache:"no-store"});
 if(r.status===401||r.status===403)return {status:"auth_rejected",detail:"Unity rejected access. Check service account permissions and credentials."};
 if(r.status===404)return {status:"project_unavailable",detail:"Unity could not find this Build Automation project. Check its numeric organization ID, GUID and setup."};
 if(!r.ok)return {status:"unavailable",detail:"Unity Build Automation is unavailable."};
 const payload:unknown=await r.json();
 if(!Array.isArray(payload))return {status:"unavailable",detail:"Unity returned an unexpected target list."};
 // Build target settings can include credentials. Never return their raw content to a customer.
 const enabledTargets=payload.filter(t=>t&&typeof t==="object"&&t.disabled!==true).length;
 return {status:"connected",targets:payload.length,enabledTargets,detail:payload.length?"Build Automation target list is accessible. Build execution stays disabled until source isolation, cost controls and licensing are verified.":"Connected. Configure a build target and source repository in Unity Cloud."};
 }catch{return {status:"unavailable",detail:"Could not reach Unity Build Automation."};}
}
