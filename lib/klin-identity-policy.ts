export const VERIFIED_PURPOSES=["business:create","business:sell","marketplace:sell","payout:request","vote:person"] as const;
export type VerifiedPurpose=typeof VERIFIED_PURPOSES[number];
export type IdentityAttestation={userId:string;providerSessionId:string;status:"verified"|"pending"|"failed"|"expired";ageOver18:boolean;uniquePersonKey:string|null;businessVerified:boolean;verifiedAt:number;expiresAt:number};
const idOk=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const ts=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function identityEligibility(attestation:IdentityAttestation|null,authenticatedUser:string,purpose:VerifiedPurpose,now=Date.now()){
 if(!VERIFIED_PURPOSES.includes(purpose)||!attestation||!idOk(authenticatedUser)||attestation.userId!==authenticatedUser||!idOk(attestation.providerSessionId)||attestation.status!=="verified"||!ts(now)||!ts(attestation.verifiedAt)||!ts(attestation.expiresAt)||now<attestation.verifiedAt||now>=attestation.expiresAt)return {allowed:false,reason:"verification-required"} as const;
 if(purpose==="vote:person")return idOk(attestation.uniquePersonKey)?{allowed:true,reason:"verified-person"} as const:{allowed:false,reason:"unique-person-required"} as const;
 if(attestation.ageOver18!==true)return {allowed:false,reason:"adult-verification-required"} as const;
 if((purpose==="business:sell"||purpose==="payout:request")&&attestation.businessVerified!==true)return {allowed:false,reason:"business-verification-required"} as const;
 return {allowed:true,reason:"verified"} as const;
}
export function identityPublicStatus(a:IdentityAttestation|null,authenticatedUser:string,now=Date.now()){
 if(!a||a.userId!==authenticatedUser)return {status:"unverified",adult:false,business:false};
 const valid=a.status==="verified"&&ts(now)&&ts(a.verifiedAt)&&ts(a.expiresAt)&&now>=a.verifiedAt&&now<a.expiresAt;
 return {status:valid?"verified":a.status==="verified"?"expired":a.status,adult:valid&&a.ageOver18===true,business:valid&&a.businessVerified===true};
}
// Accept attestations only from a verified identity provider webhook, never self-reported client claims. Do not store passport images, dates of birth or document numbers here.
