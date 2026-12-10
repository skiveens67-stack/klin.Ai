import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
export const PLUGIN_ACTIONS={
 vercel:["deployments:read","deploy:preview"],
 github:["repository:read","repository:write"],
 godaddy:["domains:read","domain:purchase"],
 stripe:["payments:read"],
 supabase:["schema:read","database:write"],
 cloudflare:["resources:read","resources:write"],
} as const;
export type PluginProvider=keyof typeof PLUGIN_ACTIONS;
export type PluginScope={owner:string;chat:string;connection:string;provider:PluginProvider};
export type PluginEnvelope={version:1;iv:string;ciphertext:string;tag:string};
const idOk=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
function aad(s:PluginScope){
 if(!s||![s.owner,s.chat,s.connection].every(idOk)||!Object.hasOwn(PLUGIN_ACTIONS,s.provider))throw Error("Invalid plugin scope");
 return Buffer.from(JSON.stringify([1,s.owner,s.chat,s.connection,s.provider]),"utf8");
}
function keyOk(key:Buffer){if(!Buffer.isBuffer(key)||key.length!==32)throw Error("Invalid encryption key");}
export function sealPluginCredential(scope:PluginScope,secret:string,key:Buffer):PluginEnvelope{
 keyOk(key);if(typeof secret!=="string"||!secret.trim()||Buffer.byteLength(secret)>4096)throw Error("Invalid credential");
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(aad(scope));
 const bytes=Buffer.concat([cipher.update(secret,"utf8"),cipher.final()]);
 return {version:1,iv:iv.toString("hex"),ciphertext:bytes.toString("hex"),tag:cipher.getAuthTag().toString("hex")};
}
export function openPluginCredential(scope:PluginScope,record:PluginEnvelope,key:Buffer){
 keyOk(key);if(!record||record.version!==1||!(/^[a-f0-9]{24}$/.test(record.iv))||!(/^[a-f0-9]{32}$/.test(record.tag))||!(/^(?:[a-f0-9]{2}){1,4096}$/.test(record.ciphertext)))throw Error("Invalid credential envelope");
 const decipher=createDecipheriv("aes-256-gcm",key,Buffer.from(record.iv,"hex"));decipher.setAAD(aad(scope));decipher.setAuthTag(Buffer.from(record.tag,"hex"));
 return Buffer.concat([decipher.update(Buffer.from(record.ciphertext,"hex")),decipher.final()]).toString("utf8");
}
const READ_ACTIONS=new Set(["deployments:read","repository:read","domains:read","payments:read","schema:read","resources:read"]);
export function pluginActionAllowed(input:{scope:PluginScope;authenticatedOwner:string;activeChat:string;action:string;grantedActions:readonly string[];revoked:boolean;explicitApproval:boolean}){
 try{aad(input.scope);}catch{return false;}
 if(input.revoked||input.scope.owner!==input.authenticatedOwner||input.scope.chat!==input.activeChat||!Array.isArray(input.grantedActions)||!(PLUGIN_ACTIONS[input.scope.provider] as readonly string[]).includes(input.action)||!input.grantedActions.includes(input.action))return false;
 return READ_ACTIONS.has(input.action)||input.explicitApproval===true;
}
// No provider calls. Approval must be verified and bound to the exact operation and price before dispatch. Never expose decrypted keys to the model or client.
