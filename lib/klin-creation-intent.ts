export type CreationKind="image"|"video"|"website"|"mobile_app"|"game"|"business"|"video_app";
export type CreationRequest={kind:CreationKind;prompt:string;sourceImageId?:string;sharedArtId?:string;sharedSourceId?:string;libraryArtId?:string;ownedArtId?:string;libraryEdit?:boolean};

// Correct only a small, explicit set of common command typos. Never rewrite the subject,
// names, code, quoted text or original message stored in history.
function normalizeCreationPrefix(value:string){
 return value.replace(/^((?:(?:yes|yeah|yep|ys|okay|ok|sure|please)[,!.]?\s+|(?:can|could|would)\s+(?:you|u)\s+|i\s+(?:want|need|would like)\s+(?:(?:you|u)\s+)?to\s+)*)(maek|mkae|mak|creat|craete|cretae|genrate|generat|genarate|d raw)(?=\s)/i,(_,prefix:string,word:string)=>{
  const fixes:Record<string,string>={maek:"make",mkae:"make",mak:"make",creat:"create",craete:"create",cretae:"create",genrate:"generate",generat:"generate",genarate:"generate","d raw":"draw"};return prefix+fixes[word.toLowerCase()];
 }).replace(/^((?:(?:yes|yeah|yep|ys|okay|ok|sure|please)[,!.]?\s+|(?:can|could|would)\s+(?:you|u)\s+|i\s+(?:want|need|would like)\s+(?:(?:you|u)\s+)?to\s+)*(?:make|create|generate|draw|design|produce)\s+(?:(?:me|us)\s+)?(?:(?:a|an|the|some|my)\s+)?(?:(?:3d|2d|realistic|animated|ai|short)\s+)*)(?:iamge|imgae|imge|imgage|pictur|picure|pitcure|vedio|vidoe|vido)(?=\s|$)/i,(match,prefix:string)=>prefix+(/(?:vedio|vidoe|vido)$/i.test(match)?"video":"image"));
}

export function creationIntent(text:string,previous?:CreationRequest):CreationRequest|null{
 const command=text.trim().replace(/^((?:please\s+)?(?:make|create|generate|draw|design)\s+(?:me|us))[.!,:]+\s+(?=(?:a\s+|an\s+)?(?:image|picture|pic|photo|video)\b)/i,"$1 ");
 const clean=normalizeCreationPrefix(command.replace(/^(?:(?:hi|hey|hello|yo)[,!.]?\s+)+(?=(?:please\s+)?(?:make|create|generate|draw|build|design|develop|produce|can|could|would|i\s+(?:want|need|would like))\b)/i,"")).replace(/^(?:yes|yeah|yep|ys|okay|ok|sure)[,!.]?\s+(?=(?:please\s+)?(?:make|create|generate|draw|build|design)\b)/i,"");
 if(!clean||clean.length>3000)return null;
 if(previous?.prompt&&["image","video"].includes(previous.kind)&&/^(?:please\s+)?(?:try again|retry|make (?:it|the (?:image|picture|video))|create it|generate it|do it|okay make it)[.!]?$/i.test(clean))return previous;
 if(previous&&!previous.prompt&&!/^(?:no|cancel|stop|never mind|actually|what|why|how|can you|can u|do you|tell me)\b/i.test(clean)&&! /\?$/.test(clean)&&! /^(?:create|make|build|generate|design)\b/i.test(clean))return {kind:previous.kind,prompt:clean};
 if(/^(?:how|why|what|where|when|explain|tell me|show me how|do not|don't)\b/i.test(clean))return null;
 const m=clean.match(/^(?:(?:please\s+)?(?:can|could|would)\s+(?:you|u)\s+|(?:i\s+(?:want|would like|need)\s+(?:(?:you|u)\s+)?to\s+)|(?:please\s+))?(?:make|create|generate|draw|build|design|develop|produce)\s+(?:(?:me|us)\s+)?(?:(?:an?|the|some|my)\s+)?(?:(?:30[- ]second|short|2d|3d|mobile|simple|basic|animated|realistic|ai)\s+)*(image|picture|pic|photo|drawing|logo|video app|video|movie|animation|website|web site|web app|app|application|game|business)\b\s*(?:of\s+|about\s+|for\s+|that\s+|with\s+|:\s*)?([\s\S]*)$/i);
 if(!m){
  // Handle a drawn subject without requiring the user to repeat "image of".
  const subject=clean.match(/^(?:please\s+)?(?:(?:can|could|would)\s+(?:you|u)\s+)?(?:please\s+)?(?:draw|sketch|paint)\s+(?:(?:me|us)\s+)?([\s\S]+)$/i)?.[1]?.trim();
  if(!subject||/^(?:out|up|on|from|attention|blood|breath|lots|near|even|back|conclusions?|comparisons?|parallels?|analogies?|inferences?|cards?|the line|(?:a|an|some|the)\s+(?:blank|bath|breath|conclusions?|comparisons?|parallels?|analog(?:y|ies)|inferences?|cards?|line between|distinction|plan|proposal))\b/i.test(subject))return null;
  return {kind:"image",prompt:subject};
 }
 const k=m[1].toLowerCase();const kind:CreationKind=["image","picture","pic","photo","drawing","logo"].includes(k)?"image":["video","movie","animation"].includes(k)?"video":["website","web site","web app"].includes(k)?"website":k==="video app"?"video_app":["app","application"].includes(k)?"mobile_app":k==="game"?"game":"business";
 let prompt=m[2].trim().replace(/^(?:of|about|for|that|with|\?+)$/i,"");
 if(!prompt&&previous?.kind===kind&&previous.prompt)prompt=previous.prompt;
 if(prompt&&k==="logo")prompt="Logo: "+prompt;
 return {kind,prompt};
}
export function creationLabel(kind:CreationKind){return ({image:"image",video:"video",website:"website",mobile_app:"app",game:"game",business:"business",video_app:"video app"})[kind]}

/** Narrow image-edit followups. Server must resolve the original from owned chat history. */
export function imageEditPrompt(text:string){const t=text.trim();return t.length<=3000&&/^(?:please\s+)?(?:make|turn|change|recolor|edit|modify|adjust|remove|add|replace)\b/i.test(t)&&(/\b(?:it|its|that|this|the (?:image|picture|photo|dragon|background|color|colour))\b/i.test(t)||/^(?:please\s+)?(?:recolor|edit)\b/i.test(t))?t:null;}
