// A small offline brain shared by all modes. Only synthetic calls are accepted.
// Does not impersonate a trained language model or fabricate knowledge.
import {calculateExact,lexicalTokens,retrieveKnowledge} from "./klin-brain-foundations.ts";
import {exactFactAnswer,appendCompletedTurn,type Session} from "./klin-brain-session.ts";
import type {KlinMode} from "./klin-ranked-brains.ts";
import {LOCAL_V_MODES} from "./klin-local-v-series.ts";
export function runOfflineFoundation(input:{synthetic:true;mode:KlinMode;prompt:string;session:Session}){
 if(input.synthetic!==true||!LOCAL_V_MODES.includes(input.mode)||typeof input.prompt!=="string"||!input.prompt.trim()||input.prompt.length>3000)return {state:"invalid"} as const;
 const {prompt,session,mode}=input;
 const complete=(text:string,method:"arithmetic"|"approved-fact"|"greeting",sourceId?:string)=>({state:"answered" as const,mode,method,text,sourceId,session:appendCompletedTurn(session,prompt,text),modelCalls:0});
 const result=calculateExact(prompt);
 if(result!==null)return complete(result,"arithmetic");
 const fact=exactFactAnswer(session,prompt);
 if(fact)return complete(fact.text,"approved-fact",fact.sourceId);
 const tokens=lexicalTokens(prompt);
 if(tokens.length===1&&["hello","hi","hey"].includes(tokens[0]))return complete("Hello. How can I help?","greeting");
 const evidence=retrieveKnowledge(prompt,session.facts.map(f=>({id:f.id,text:f.question+" "+f.answer})));
 return {state:"model-required",mode,session,evidence,modelCalls:0} as const;
}
