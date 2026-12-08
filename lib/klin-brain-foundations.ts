// Provider-free deterministic utilities. Not a trained tokenizer or language model.
export function lexicalTokens(text:string):string[]{
 if(typeof text!=="string"||text.length>16000)throw Error("Invalid text");
 return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
}
export type KnowledgeEntry={id:string;text:string};
export function retrieveKnowledge(query:string,entries:readonly KnowledgeEntry[],limit=3){
 if(!Number.isSafeInteger(limit)||limit<1||limit>5||entries.length>200)throw Error("Invalid retrieval bounds");
 const terms=new Set(lexicalTokens(query)),ids=new Set<string>();
 const scored=entries.map(entry=>{
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(entry.id)||ids.has(entry.id)||typeof entry.text!=="string"||entry.text.length>2000)throw Error("Invalid knowledge entry");
  ids.add(entry.id);
  const words=new Set(lexicalTokens(entry.text));
  const overlap=[...terms].filter(t=>words.has(t)).length;
  return {id:entry.id,text:entry.text,score:overlap/Math.max(1,terms.size)};
 });
 return scored.filter(e=>e.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit);
}
// Accept explicit arithmetic only. Never eval input or execute code.
export function calculateExact(prompt:string):string|null{
 if(typeof prompt!=="string"||prompt.length>160)return null;
 const m=prompt.trim().match(/^(?:calculate\s+|what is\s+)?(-?\d{1,15})\s*([+*\-\/]|plus|minus|times|divided by)\s*(-?\d{1,15})\s*\??$/i);
 if(!m)return null;
 const a=BigInt(m[1]),b=BigInt(m[3]),op=m[2].toLowerCase();
 if(op==="+"||op==="plus")return String(a+b);
 if(op==="-"||op==="minus")return String(a-b);
 if(op==="*"||op==="times")return String(a*b);
 if(b===BigInt(0))return "Division by zero is undefined.";
 if(a%b===BigInt(0))return String(a/b);
 let x=a<BigInt(0)?-a:a,y=b<BigInt(0)?-b:b;
 while(y!==BigInt(0)){const r=x%y;x=y;y=r;}
 return String((b<BigInt(0)?-a:a)/x)+"/"+String((b<BigInt(0)?-b:b)/x);
}
// Only synthetic, explicitly opted-in inputs. No private knowledge, database reads,
// provider calls, persisted state, billing changes or tool execution.
export function deterministicBrain(input:{synthetic:true;prompt:string;knowledge?:readonly KnowledgeEntry[]}){
 if(input.synthetic!==true||typeof input.prompt!=="string"||!input.prompt.trim()||input.prompt.length>3000)return {state:"invalid"} as const;
 const arithmetic=calculateExact(input.prompt);
 if(arithmetic!==null)return {state:"answered",method:"exact-arithmetic",text:arithmetic} as const;
 const evidence=retrieveKnowledge(input.prompt,input.knowledge??[]);
 return {state:"model-required",evidence} as const;
}
