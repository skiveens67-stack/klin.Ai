// Only the fixed synthetic connectivity message may reach Gemini in this hosted diagnostic.
export const QA_PING="QA connectivity test: acknowledge this message and reply with your assigned worker ID.";
export async function geminiPing(workerId:string,feature:string,key:string,model:string,fetcher:typeof fetch=fetch){
 if(!/^qa-(0[1-9]|[1-5][0-9])$/.test(workerId)||!/^gemini-[a-z0-9.-]+$/i.test(model)||!key.trim())return null;
 try{
 const r=await fetcher("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{role:"user",parts:[{text:"Synthetic connectivity diagnostic. Your assigned ID is "+workerId+". Your assigned test category is "+feature.slice(0,100)+". Acknowledge receipt with your exact assigned ID and a short sentence. Do not claim any actual browser testing, external action or repair."}]}],generationConfig:{maxOutputTokens:128,temperature:0}}),signal:AbortSignal.timeout(15000),redirect:"error",cache:"no-store"});
 if(!r.ok)return null;
 const d=await r.json() as {promptFeedback?:{blockReason?:string};candidates?:{finishReason?:string;content?:{parts?:{text?:string;thought?:boolean}[]}}[]};
 const candidate=d.candidates?.[0];if(d.promptFeedback?.blockReason||candidate?.finishReason!=="STOP")return null;
 const text=candidate.content?.parts?.filter(p=>!p.thought).map(p=>p.text??"").join("\n").trim();
 return text&&text.length<=1000&&text.includes(workerId)?text:null;
 }catch{return null;}
}
