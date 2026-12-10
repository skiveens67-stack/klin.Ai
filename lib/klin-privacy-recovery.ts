import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
const idOk=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const timeOk=(v:number)=>Number.isSafeInteger(v)&&v>=0;
const hash=(v:string)=>createHash("sha256").update(v,"utf8").digest("hex");
type ExportRow={owner:string;id:string;kind:"profile"|"chat"|"project";title:string;body:string;createdAt:number};
export function buildScopedAccountExport(authenticatedOwner:string,rows:readonly ExportRow[],recentlyReauthenticated:boolean){
 if(!idOk(authenticatedOwner)||recentlyReauthenticated!==true||!Array.isArray(rows)||rows.length>10000)throw Error("Reauthentication required or export too large");
 let total=0;const seen=new Set<string>();
 const data=rows.filter(r=>r?.owner===authenticatedOwner).map(r=>{
  if(!idOk(r.id)||!["profile","chat","project"].includes(r.kind)||typeof r.title!=="string"||r.title.length>300||typeof r.body!=="string"||r.body.length>20000||!timeOk(r.createdAt)||seen.has(r.kind+":"+r.id))throw Error("Invalid export row");
  seen.add(r.kind+":"+r.id);total+=Buffer.byteLength(r.title)+Buffer.byteLength(r.body);
  if(total>20*1024*1024)throw Error("Export byte budget exceeded");
  // Explicit fields only: never include record metadata, access tokens, hashes or encrypted plugin credentials.
  return {id:r.id,kind:r.kind,title:r.title,body:r.body,createdAt:r.createdAt};
 });
 return {format:"klin-account-export-v1",data};
}
type Recovery={owner:string;session:string;digest:string;issuedAt:number;expiresAt:number;used:boolean};
export function issueRecoveryTicket(input:{owner:string;session:string;trustedRecoveryProof:boolean;now:number}){
 if(!idOk(input.owner)||!idOk(input.session)||input.trustedRecoveryProof!==true||!timeOk(input.now)||!Number.isSafeInteger(input.now+600000))throw Error("Recovery proof required");
 const token=randomBytes(32).toString("base64url");
 const record:Recovery={owner:input.owner,session:input.session,digest:hash(token),issuedAt:input.now,expiresAt:input.now+600000,used:false};
 return {token,record};
}
export function consumeRecoveryTicket(input:{record:Recovery;owner:string;session:string;token:string;now:number;trustedRecoveryProof:boolean}):Recovery|null{
 const r=input.record;
 if(!r||r.used!==false||r.owner!==input.owner||r.session!==input.session||input.trustedRecoveryProof!==true||!timeOk(input.now)||!timeOk(r.issuedAt)||!timeOk(r.expiresAt)||input.now<r.issuedAt||input.now>=r.expiresAt||!(/^[A-Za-z0-9_-]{43}$/.test(input.token))||!(/^[a-f0-9]{64}$/.test(r.digest)))return null;
 if(!timingSafeEqual(Buffer.from(hash(input.token),"hex"),Buffer.from(r.digest,"hex")))return null;
 return {...r,used:true};
}
// A trusted recovery service must atomically consume the ticket and revoke old sessions;
// this pure helper alone cannot guarantee single use, reset passwords, or restore access.
