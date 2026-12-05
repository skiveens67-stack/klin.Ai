// Exact, conservative matching: no private prompts, no fuzzy personal-image reuse.
export function reusableArtKey(value:string){
 const text=value.trim().toLowerCase().replace(/^(?:a|an|the)\s+/,"").replace(/[.!]+$/,"").trim().replace(/\s+/g," ");
 if(!/^[a-z][a-z0-9 -]{1,79}$/.test(text)||/\b(?:my|our|me|us|new|unique|original|another|different|person|portrait|photo of|private|custom)\b/.test(text))return null;
 return text;
}
export function exactSharedMatch(prompt:string,art:{id:string;title:string}[]){const key=reusableArtKey(prompt);return key?art.find(a=>reusableArtKey(a.title)===key)?.id??null:null;}
