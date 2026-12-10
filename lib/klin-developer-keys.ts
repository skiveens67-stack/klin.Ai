import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
export const API_SCOPES=["chat:write","image:create","video:create","projects:read","projects:write"] as const;
export type ApiScope=typeof API_SCOPES[number];
export type ApiKeyRecord={id:string;owner:string;digest:string;scopes:ApiScope[];createdAt:number;expiresAt:number;revokedAt:number|null};
const idOk=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const scopesOk=(v:unknown):v is ApiScope[]=>Array.isArray(v)&&v.length>0&&v.length<=API_SCOPES.length&&new Set(v).size===v.length&&v.every(s=>API_SCOPES.includes(s));
const digest=(v:string)=>createHash("sha256").update(v,"utf8").digest("hex");
const validTime=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function issueDeveloperKey(owner:string,scopes:ApiScope[],now=Date.now(),ttlMs=30*86400000){
 if(!idOk(owner)||!scopesOk(scopes)||!validTime(now)||!Number.isSafeInteger(ttlMs)||ttlMs<60000||ttlMs>365*86400000||!Number.isSafeInteger(now+ttlMs))throw Error("Invalid API key request");
 const id=randomBytes(16).toString("hex"),token="klin_"+id+"_"+randomBytes(32).toString("base64url");
 const record:ApiKeyRecord={id,owner,digest:digest(token),scopes:[...scopes],createdAt:now,expiresAt:now+ttlMs,revokedAt:null};
 // Return plaintext once to the authenticated owner. Persist only record.
 return {token,record};
}
export function developerKeyId(token:unknown){
 return typeof token==="string"&&/^klin_[a-f0-9]{32}_[A-Za-z0-9_-]{43}$/.test(token)?token.slice(5,37):null;
}
export function verifyDeveloperKey(token:unknown,record:ApiKeyRecord|null,scope:ApiScope,now=Date.now()){
 if(typeof token!=="string"||!record||developerKeyId(token)!==record.id||!idOk(record.owner)||!scopesOk(record.scopes)||!record.scopes.includes(scope)||!validTime(now)||!validTime(record.createdAt)||!validTime(record.expiresAt)||now<record.createdAt||now>=record.expiresAt||record.revokedAt!==null||!(/^[a-f0-9]{64}$/.test(record.digest)))return false;
 return timingSafeEqual(Buffer.from(digest(token),"hex"),Buffer.from(record.digest,"hex"));
}
export function revokeDeveloperKey(record:ApiKeyRecord,authenticatedOwner:string,now=Date.now()){
 if(record.owner!==authenticatedOwner||!validTime(now)||now<record.createdAt)throw Error("Not authorized");
 return {...record,scopes:[...record.scopes],revokedAt:record.revokedAt??now};
}
export function publicDeveloperKey(record:ApiKeyRecord){
 const {id,owner,scopes,createdAt,expiresAt,revokedAt}=record;return {id,owner,scopes:[...scopes],createdAt,expiresAt,revokedAt};
}
// Provider quota, plan checks, atomic usage accounting and durable storage belong in the authenticated API route.
