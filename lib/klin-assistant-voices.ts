export const KLIN_ASSISTANT_VOICE_PROFILES=[
 {id:"klin-kai",label:"Kai · calm and clear",pitch:1,rate:1,slot:0},
 {id:"klin-luna",label:"Luna · friendly and expressive",pitch:1.18,rate:1.04,slot:1},
 {id:"klin-atlas",label:"Atlas · deep and steady",pitch:.63,rate:.88,slot:2},
 {id:"klin-nova",label:"Nova · energetic",pitch:1.16,rate:1.16,slot:3},
 {id:"klin-echo",label:"Echo · soft and neutral",pitch:.93,rate:.9,slot:4},
 {id:"klin-aria",label:"Aria · professional",pitch:1.04,rate:.96,slot:5},
 {id:"klin-orion",label:"Orion · relaxed",pitch:.84,rate:.89,slot:6}
] as const;
export function assistantVoiceProfile(id:unknown){return KLIN_ASSISTANT_VOICE_PROFILES.find(v=>v.id===id);}
export function isDeviceAssistantVoice(id:unknown){return id==="device"||!!assistantVoiceProfile(id);}
export function configureAssistantUtterance(u:SpeechSynthesisUtterance,id:string,voices:readonly SpeechSynthesisVoice[]){
 const profile=assistantVoiceProfile(id);
 const lang=u.lang.toLowerCase(),base=lang.split("-")[0];
 const exact=voices.filter(v=>v.lang.toLowerCase()===lang);
 const matching=(exact.length?exact:voices.filter(v=>v.lang.toLowerCase().split("-")[0]===base)).slice().sort((a,b)=>a.voiceURI.localeCompare(b.voiceURI));
 if(profile){u.pitch=profile.pitch;u.rate=profile.rate;}
 if(matching.length)u.voice=matching[(profile?.slot??0)%matching.length];
 return u;
}
