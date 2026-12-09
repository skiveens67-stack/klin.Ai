// Isolated integration for all 21 modes. No production route, customer data,
 // arbitrary code execution, network access or billing.
import {LOCAL_V_MODES,runLocalMode} from "../lib/klin-local-v-series.ts";
import {runOfflineFoundation} from "../lib/klin-offline-foundation.ts";
import {newSyntheticSession,appendCompletedTurn} from "../lib/klin-brain-session.ts";
import {executeLocalTool} from "./klin-local-reasoning.mjs";
import {renderKlino} from "./klino-volume.mjs";
export async function runMediumPrototype(input,options={}){
 if(!input||input.synthetic!==true||!LOCAL_V_MODES.includes(input.mode)||typeof input.prompt!=="string"||!input.prompt.trim()||input.prompt.length>3000)return {state:"invalid"};
 if(options.signal?.aborted)return {state:"cancelled"};
 const session=input.session??newSyntheticSession(),mode=input.mode;
 // Explicit tool syntax only. Classifier predictions never authorize actions.
 const expression=input.prompt.match(/^calculate:\s*([0-9+*/()\s-]+)$/i);
 if(expression){
  const result=executeLocalTool({synthetic:true,tool:"arithmetic",expression:expression[1]});
  if(result.state!=="ready")return {state:"invalid",mode};
  const text=String(result.value);
  return {state:"answered",method:"local-tool",mode,text,session:appendCompletedTurn(session,input.prompt,text),modelCalls:0};
 }
 const scene=input.prompt.trim().match(/^klino (image|frames): (orb|mountain|wave)$/i);
 if(scene){
  const artifact=renderKlino({synthetic:true,scene:scene[2].toLowerCase(),frames:scene[1].toLowerCase()==="image"?1:12});
  return {state:"artifact",method:"procedural-klino",mode,artifact,session,modelCalls:0};
 }
 const offline=runOfflineFoundation({synthetic:true,mode,prompt:input.prompt,session});
 if(offline.state!=="model-required")return offline;
 // Unknown general language requests require real approved local model weights.
 // No external inference fallback and no pretend answer from the tiny bigram.
 if(options.allowLocalInference!==true)return {state:"model-required",mode,session,evidence:offline.evidence,modelCalls:0};
 const memories=session.facts.map((f,i)=>({slot:i+1,question:f.question,answer:f.answer}));
 const answer=await runLocalMode({synthetic:true,mode,prompt:input.prompt},{env:options.env,fetcher:options.fetcher,signal:options.signal,syntheticMemories:memories,history:session.history});
 // Keep the same bounded conversation contract for local inference as for offline tools.
 // Failed or cancelled requests must not be recorded as completed turns.
 if(options.signal?.aborted)return {state:"cancelled",mode,session,modelCalls:answer.calls};
 if(answer.state!=="ready")return {...answer,session,modelCalls:answer.calls};
 if(typeof answer.text!=="string"||!answer.text.trim()||answer.text.length>4000)
  return {state:"invalid",mode,session,modelCalls:answer.calls};
 return {...answer,session:appendCompletedTurn(session,input.prompt,answer.text),modelCalls:answer.calls};
}
