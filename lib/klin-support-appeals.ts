// Isolated support workflow; authenticated identities and durable persistence must be supplied by server.
const id=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
type Case={id:string;owner:string;decisionId:string;originalReviewer:string;reason:string;state:"pending"|"upheld"|"overturned";reviewer?:string;resolution?:string};
export function createAppealFixture(){
 const cases=new Map<string,Case>(),decisions=new Set<string>();
 return {
  submit(input:{id:string;owner:string;decisionId:string;originalReviewer:string;reason:string}){
   if(![input.id,input.owner,input.decisionId,input.originalReviewer].every(id)||typeof input.reason!=="string"||input.reason.trim().length<10||input.reason.length>3000||cases.has(input.id)||decisions.has(input.owner+":"+input.decisionId)||cases.size>=1000)throw Error("Invalid or duplicate appeal");
   const row:Case={id:input.id,owner:input.owner,decisionId:input.decisionId,originalReviewer:input.originalReviewer,reason:input.reason.trim(),state:"pending"};
   cases.set(row.id,row);decisions.add(row.owner+":"+row.decisionId);return {...row};
  },
  read(owner:string,caseId:string){const row=cases.get(caseId);return row?.owner===owner?{...row}:null;},
  // Reviewer identity and role must be established server-side, never from a public payload.
  resolve(input:{id:string;reviewer:string;authorized:boolean;state:"upheld"|"overturned";resolution:string}){
   const row=cases.get(input.id);
   if(!row||row.state!=="pending"||input.authorized!==true||!id(input.reviewer)||input.reviewer===row.originalReviewer||input.reviewer===row.owner||!["upheld","overturned"].includes(input.state)||typeof input.resolution!=="string"||input.resolution.trim().length<10||input.resolution.length>3000)throw Error("Independent authorized review required");
   const next:Case={...row,state:input.state,reviewer:input.reviewer,resolution:input.resolution.trim()};cases.set(row.id,next);return {...next};
  }
 };
}
