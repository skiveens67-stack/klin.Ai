// Voice names are proposed original profiles, not cloned provider voices.
export const KLIN_VOICES=[
 {id:"kai",name:"Kai",style:"Calm and clear"},{id:"luna",name:"Luna",style:"Friendly and expressive"},{id:"atlas",name:"Atlas",style:"Deep and steady"},{id:"nova",name:"Nova",style:"Energetic"},{id:"echo",name:"Echo",style:"Soft and neutral"},{id:"aria",name:"Aria",style:"Professional"},{id:"orion",name:"Orion",style:"Relaxed"},{id:"klinie",name:"Klinie",style:"Playful"}
] as const;
export type VoiceId=typeof KLIN_VOICES[number]["id"];
type Provider="elevenlabs"|"klin-local";
type VoiceMapping={id:VoiceId;provider:Provider;modelVoiceId:string;approved:boolean;verified:boolean};
export function chooseVoice(input:{voice:unknown;speed:unknown;style:unknown},mappings:readonly VoiceMapping[],localEnabled:boolean){
 if(!KLIN_VOICES.some(v=>v.id===input.voice)||typeof input.speed!=="number"||!Number.isFinite(input.speed)||input.speed<0.5||input.speed>2||typeof input.style!=="string"||!["natural","happy","calm","serious"].includes(input.style))throw Error("Invalid voice preferences");
 const candidates=mappings.filter(m=>m.id===input.voice&&m.approved===true&&m.verified===true&&typeof m.modelVoiceId==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(m.modelVoiceId));
 for(const provider of (localEnabled?["klin-local","elevenlabs"]:["elevenlabs"]) as Provider[]){const options=candidates.filter(m=>m.provider===provider);if(options.length===1)return {state:"configured",voice:options[0],speed:input.speed,style:input.style} as const;if(options.length>1)return {state:"ambiguous"} as const;}
 return {state:"unavailable"} as const;
}
export type TrainingRecording={source:"consenting-actor"|"licensed-recording"|"provider-output";recordingSha256:string;licenseReference:string;trainingRightsVerified:boolean;voiceConsentVerified:boolean;revoked:boolean};
export function voiceTrainingEligible(r:TrainingRecording){
 return !!r&&["consenting-actor","licensed-recording","provider-output"].includes(r.source)&&typeof r.recordingSha256==="string"&&/^[a-f0-9]{64}$/.test(r.recordingSha256)&&typeof r.licenseReference==="string"&&r.licenseReference.trim().length>0&&r.licenseReference.length<=300&&r.trainingRightsVerified===true&&r.voiceConsentVerified===true&&r.revoked===false;
}
// Source-specific training rights must be verified before training. No voice generation or training is performed here.
