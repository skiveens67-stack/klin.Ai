// Conservative prompt-metadata matching of owned, completed images. No external vision calls.
export type SavedCandidate={id:string;prompt:string};
const normalize=(s:string)=>s.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^(?:a|an|the)\s+/,"").replace(/\s+/g," ").trim().replace(/^(?:(realistic|photorealistic)\s+)?(?:photo|photograph) of (?:a |an |the )?/,"realistic ").replace(/^((?:realistic |photorealistic |cartoon |illustrated )?)(barking|sleeping|sitting|running|standing) (dog|puppy|cat|kitten)$/,"$1$3 $2");
const prohibited=/\b(?:new|unique|original|another|different|custom|private|nude|naked|bully|humiliate|explicit|sexy|sexual)\b/i;
const animal=/^(?:(realistic|photorealistic|cartoon|illustrated)\s+)?(dog|puppy|cat|kitten)(?:\s+(barking|sleeping|sitting|running|standing))?$/;
const subject=(s:string)=>s==="puppy"?"dog":s==="kitten"?"cat":s;
export function selectOwnedArtwork(prompt:string,items:SavedCandidate[]):{id:string;edit:boolean}|null{
 if(!prompt||prohibited.test(prompt))return null;
 const key=normalize(prompt),q=animal.exec(key);
 // Only auto-reuse recognized benign animal prompts. Arbitrary prompts need actual review.
 if(!q)return null;
 let best:{id:string;edit:boolean;score:number}|null=null;
 for(const item of items){
  if(!item||typeof item.prompt!=="string"||prohibited.test(item.prompt))continue;
  const k=normalize(item.prompt),p=animal.exec(k);
  if(!p||subject(p[2])!==subject(q[2]))continue;
  // Explicit age/subject distinctions are retained.
  if(q[2]!==p[2]&&(q[2]==="puppy"||q[2]==="kitten"))continue;
  const realistic=(s:string|undefined)=>s==="realistic"||s==="photorealistic";
  if(!q[1]&&!realistic(p[1]))continue; // Unknown or cartoon style never replaces a generic photo request.
  const styleMatch=!q[1]||q[1]===p[1]||(realistic(q[1])&&realistic(p[1]));
  const actionMatch=!q[3]||q[3]===p[3];
  const edit=!styleMatch||!actionMatch;
  const score=(edit?0:100)+(realistic(p[1])&&!q[1]?20:0)+(q[2]===p[2]?5:0)+(k===key?10:0)+(styleMatch?3:0);
  if(!best||score>best.score)best={id:item.id,edit,score};
 }
 return best?{id:best.id,edit:best.edit}:null;
}
