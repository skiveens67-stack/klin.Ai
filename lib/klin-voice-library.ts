// Shared voice asset eligibility contract. No network call, cloning or generation.
export type VoiceAsset={profile:string;language:"ja"|"en-US";mood:string;text:string;sha256:string;source:"provider-output"|"consenting-adult"|"licensed-local";licenseReference:string;playbackRightsVerified:boolean;trainingRightsVerified:boolean;voiceConsentVerified:boolean;reviewed:boolean;revoked:boolean;under18UseApproved:boolean};
export type VoiceRequest={profile:string;language:"ja"|"en-US";mood:string;text:string};
const validDigest=(v:string)=>/^[a-f0-9]{64}$/.test(v);
export function eligibleVoiceAsset(a:VoiceAsset,minorAudience:boolean,purpose:"playback"|"training"){
 if(!a||!validDigest(a.sha256)||!a.licenseReference?.trim()||!a.voiceConsentVerified||a.revoked||!a.reviewed)return false;
 if(minorAudience&&!a.under18UseApproved)return false;
 if(purpose==="training")return a.trainingRightsVerified===true;
 return a.playbackRightsVerified===true;
}
export function findReusableVoiceAsset(request:VoiceRequest,assets:readonly VoiceAsset[],minorAudience:boolean){
 const matches=assets.filter(a=>eligibleVoiceAsset(a,minorAudience,"playback")&&a.profile===request.profile&&a.language===request.language&&a.mood===request.mood&&a.text===request.text);
 return matches.length===1?matches[0]:null;
}
// Exact phrase match only. Never concatenate arbitrary words, fall back across speakers,
// reuse private user speech globally, or represent recorded clips as an independent model.
