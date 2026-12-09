// UI reactions are expressive animations, not claims of actual feelings.
export type ReplyReaction="joy"|"sad"|"surprise"|"angry"|"safe"|"proud"|"think"|"wave";
export function replyReaction(user:string,reply:string):ReplyReaction{
 const s=user.toLowerCase(),r=reply.toLowerCase();
 if(/\b(?:unsafe|scared|afraid|threatened|danger|protect me|stay safe)\b/.test(s))return "safe";
 if(/\b(?:sad|grieving|heartbroken|passed away|crying|upset)\b/.test(s)||s.includes(":klin_sad:"))return "sad";
 if(/\b(?:mad|angry|furious|unfair|frustrated|annoyed)\b/.test(s))return "angry";
 if(/\b(?:proud|passed my|achieved|accomplished|i won)\b/.test(s))return "proud";
 if(/\b(?:wow|amazing|surprising|unbelievable|shocked)\b/.test(s)||s.includes(":klin_shock:"))return "surprise";
 if(/\b(?:congratulations|congrats|great news|well done|happy birthday|happy|thank you|celebrate|awesome)\b/.test(s+" "+r)||s.includes(":klin_laugh:"))return "joy";
 return "wave";
}
export function draftParts(value:string){
 const pattern=/:klin_[a-z]+:|:klinmy_[a-z]+_[a-f0-9]{6}_(?:bounce|wiggle|pulse|float|spin|still)_[a-z0-9-]{1,20}:/g;
 return {text:value.replace(pattern,""),tokens:value.match(pattern)??[]};
}
export function composeDraft(text:string,tokens:string[]){
 return text+(tokens.length?(text&&!/\s$/.test(text)?" ":"")+tokens.join(" "):"");
}
export function atLatest(height:number,top:number,viewport:number,tolerance=32){return Math.max(0,height-Math.max(0,top)-viewport)<=tolerance;}

// Reconcile actual scroll geometry after keyboard/viewport changes without
// interrupting an active gesture or snapping a reader away from older messages.
export function resizeFollowAction(height:number,top:number,viewport:number,following:boolean,manual:boolean):"hold"|"resume"|"follow"{
 if(manual||!Number.isFinite(height)||!Number.isFinite(top)||!Number.isFinite(viewport)||viewport<=0||height<0)return "hold";
 if(atLatest(height,top,viewport))return "resume";
 return following?"follow":"hold";
}
