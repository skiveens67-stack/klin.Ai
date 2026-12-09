// The database is authoritative. Never remove a successful image on an ambiguous RPC result.
export type MediaSettlement="refunded"|"ready"|"unverified";
export async function reconcileFailedMedia(input:{
 refund:()=>Promise<boolean>;
 readState:()=>Promise<string|null>;
 removeUploaded?:()=>Promise<boolean>;
}):Promise<{state:MediaSettlement;needsReview:boolean}>{
 let refundAcknowledged=false;
 try{refundAcknowledged=await input.refund();}catch{/* verify state even after transport failure */}
 let state:string|null=null;
 try{state=await input.readState();}catch{/* unknown state is not permission to delete */}
 if(state==="ready")return {state:"ready",needsReview:!refundAcknowledged};
 if(state!=="refunded")return {state:"unverified",needsReview:true};
 let cleaned=true;
 if(input.removeUploaded){try{cleaned=await input.removeUploaded();}catch{cleaned=false;}}
 return {state:"refunded",needsReview:!cleaned};
}
