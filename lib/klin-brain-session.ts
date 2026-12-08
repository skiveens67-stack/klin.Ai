// Synthetic in-memory conversation foundation. No database, network, billing,
// customer data or implicit learning. Not an authentication or authorization boundary.
export type Turn={role:"user"|"assistant";content:string};
export type Fact={id:string;question:string;answer:string};
export type Session={history:readonly Turn[];facts:readonly Fact[]};
const MAX_TURNS=24,MAX_FACTS=100;
const normalize=(s:string)=>s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ").replace(/[?.!]+$/,"").trim();
function bounded(value:string,max:number){return typeof value==="string"&&value.trim().length>0&&value.length<=max;}
export function newSyntheticSession():Session{return {history:[],facts:[]};}
export function rememberApprovedFact(session:Session,fact:Fact):Session{
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(fact.id)||!bounded(fact.question,300)||!bounded(fact.answer,1000)||!normalize(fact.question))throw Error("Invalid fact");
 const key=normalize(fact.question);
 if(session.facts.some(f=>f.id!==fact.id&&normalize(f.question)===key))throw Error("Ambiguous fact");
 const facts=session.facts.filter(f=>f.id!==fact.id);
 if(facts.length>=MAX_FACTS)throw Error("Fact limit");
 return {...session,facts:[...facts,{id:fact.id,question:fact.question,answer:fact.answer}]};
}
export function forgetApprovedFact(session:Session,id:string):Session{
 return {...session,facts:session.facts.filter(f=>f.id!==id)};
}
export function exactFactAnswer(session:Session,prompt:string){
 if(!bounded(prompt,300))return null;
 const matches=session.facts.filter(f=>normalize(f.question)===normalize(prompt));
 return matches.length===1?{text:matches[0].answer,sourceId:matches[0].id}:null;
}
export function appendCompletedTurn(session:Session,prompt:string,answer:string):Session{
 if(!bounded(prompt,3000)||!bounded(answer,4000))throw Error("Invalid turn");
 const history:Turn[]=[...session.history,{role:"user",content:prompt},{role:"assistant",content:answer}];
 return {...session,history:history.slice(-MAX_TURNS)};
}
export function clearSyntheticSession():Session{return newSyntheticSession();}
