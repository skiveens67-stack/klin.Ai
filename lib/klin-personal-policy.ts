// Phase 30 permission contract. Settings are untrusted customization, not system instructions.
export const PERSONAL_VOICE_IDS=["kai","luna","atlas","nova","echo","orion","klinie","device"] as const;
export type PersonalConfig={name:string;purpose:string;rules:string;appearance:"blue"|"silver"|"purple"|"green";voice:typeof PERSONAL_VOICE_IDS[number];memoryEnabled:boolean};
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const str=(v:unknown,n:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
export function parsePersonalConfig(value:unknown):PersonalConfig{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid assistant settings");
 const x=value as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["name","purpose","rules","appearance","voice","memoryEnabled"].includes(k))||!str(x.name,60)||!str(x.purpose,500)||typeof x.rules!=="string"||x.rules.length>3000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x.rules)||typeof x.memoryEnabled!=="boolean"||typeof x.appearance!=="string"||!["blue","silver","purple","green"].includes(x.appearance)||!PERSONAL_VOICE_IDS.some(v=>v===x.voice))throw Error("Invalid assistant settings");
 return {name:x.name.trim(),purpose:x.purpose.trim(),rules:x.rules.trim(),appearance:x.appearance as PersonalConfig["appearance"],voice:x.voice as PersonalConfig["voice"],memoryEnabled:x.memoryEnabled};
}
export function personalScope(input:{owner:string;assistant:string;authenticatedOwner:string;requestedAssistant:string;external:boolean;memoryEnabled:boolean;action:"chat"|"memory:read"|"memory:clear"|"configure"|"external:embed"|"external:write"|"spend"}){
 if(!input||!id(input.owner)||!id(input.assistant)||input.owner!==input.authenticatedOwner||input.assistant!==input.requestedAssistant||input.external!==false)return false;
 if(input.action==="memory:read")return input.memoryEnabled===true;
 return ["chat","memory:clear","configure"].includes(input.action);
}
export function personalBranding(verifiedWhiteLabelEntitlement:boolean){return {showPoweredByKlin:verifiedWhiteLabelEntitlement!==true,mandatorySafetyDisclosures:true,mandatoryAssetCredits:true,checkoutEnabled:false};}
export function personalTaskBudget(input:{approvedMaxTenths:number;spentTenths:number;requestedTenths:number;remainingMs:number;stepBoundMs:number;approvalVerified:boolean}){
 const values=[input.approvedMaxTenths,input.spentTenths,input.requestedTenths,input.remainingMs,input.stepBoundMs];
 return input.approvalVerified===true&&values.every(n=>Number.isSafeInteger(n)&&n>=0)&&input.requestedTenths>0&&input.stepBoundMs>0&&input.spentTenths<=input.approvedMaxTenths&&input.requestedTenths<=input.approvedMaxTenths-input.spentTenths&&input.stepBoundMs<=input.remainingMs;
}
// Budget checking is not a reservation or ledger. Rate activation and external embeds remain disabled.
