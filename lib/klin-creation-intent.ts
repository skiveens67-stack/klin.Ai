export type CreationKind="image"|"video"|"website"|"mobile_app"|"game"|"business"|"video_app";
export type CreationRequest={kind:CreationKind;prompt:string};
export function creationIntent(text:string,previous?:CreationRequest):CreationRequest|null{
 const clean=text.trim().replace(/^(?:yes|yeah|yep|ys|okay|ok|sure)[,!.]?\s+(?=(?:please\s+)?(?:make|create|generate|draw|build|design)\b)/i,"");
 if(!clean||clean.length>3000)return null;
 if(previous?.prompt&&["image","video"].includes(previous.kind)&&/^(?:please\s+)?(?:try again|retry|make (?:it|the (?:image|picture|video))|create it|generate it|do it|okay make it)[.!]?$/i.test(clean))return previous;
 if(previous&&!previous.prompt&&!/^(?:no|cancel|stop|never mind|actually|what|why|how|can you|can u|do you|tell me)\b/i.test(clean)&&! /\?$/.test(clean)&&! /^(?:create|make|build|generate|design)\b/i.test(clean))return {kind:previous.kind,prompt:clean};
 if(/^(?:how|why|what|where|when|explain|tell me|show me how|do not|don't)\b/i.test(clean))return null;
 const m=clean.match(/^(?:(?:please\s+)?(?:can|could|would)\s+(?:you|u)\s+|(?:i\s+(?:want|would like|need)\s+(?:(?:you|u)\s+)?to\s+)|(?:please\s+))?(?:make|create|generate|draw|build|design|develop|produce)\s+(?:(?:me|us)\s+)?(?:(?:an?|the|some|my)\s+)?(?:(?:30[- ]second|short|2d|3d|mobile|simple|basic|animated|realistic|ai)\s+)*(image|picture|pic|photo|drawing|logo|video app|video|movie|animation|website|web site|web app|app|application|game|business)\b\s*(?:of\s+|about\s+|for\s+|that\s+|with\s+|:\s*)?([\s\S]*)$/i);
 if(!m)return null;
 const k=m[1].toLowerCase();const kind:CreationKind=["image","picture","pic","photo","drawing","logo"].includes(k)?"image":["video","movie","animation"].includes(k)?"video":["website","web site","web app"].includes(k)?"website":k==="video app"?"video_app":["app","application"].includes(k)?"mobile_app":k==="game"?"game":"business";
 let prompt=m[2].trim().replace(/^(?:of|about|for|that|with|\?+)$/i,"");
 if(!prompt&&previous?.kind===kind&&previous.prompt)prompt=previous.prompt;
 if(prompt&&k==="logo")prompt="Logo: "+prompt;
 return {kind,prompt};
}
export function creationLabel(kind:CreationKind){return ({image:"image",video:"video",website:"website",mobile_app:"app",game:"game",business:"business",video_app:"video app"})[kind]}
