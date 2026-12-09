// Server policy helpers. Actual release budget and invitations belong only in private configuration.
// Manifest records must be verified against actual installed checkpoint files by the inference service.
export function earlyAccessPolicy(env,now=Date.now()){
 const start=Date.parse(env.KLIN_EARLY_ACCESS_START??""),end=Date.parse(env.KLIN_EARLY_ACCESS_END??"");
 const ids=(env.KLIN_EARLY_ACCESS_USERS??"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 if(!Number.isFinite(start)||!Number.isFinite(end)||end-start!==14*86400000||ids.length===0||ids.length>20||ids.some(id=>!uuid.test(id))||new Set(ids).size!==ids.length)return {valid:false,open:false,ids:[]};
 return {valid:true,open:now>=start&&now<end,ids};
}

export function earlyAccessDecision(policy,user){
 if(!policy.valid||!policy.open)return "closed";
 if(!user)return "login";
 if(typeof user.id!=="string"||!user.email_confirmed_at||!policy.ids.includes(user.id.toLowerCase()))return "denied";
 return "allowed";
}

export function releaseManifestAllows(manifest,budget,requestedId){
 if(!Number.isSafeInteger(budget)||budget<=0||!Array.isArray(manifest)||!manifest.length||manifest.length>100||typeof requestedId!=="string")return false;
 let total=0;const ids=new Set(),digests=new Set();
 for(const model of manifest){
 if(!model||typeof model.id!=="string"||!model.id||ids.has(model.id)||typeof model.sha256!=="string"||!/^[0-9a-f]{64}$/.test(model.sha256)||digests.has(model.sha256)||!Number.isSafeInteger(model.parameters)||model.parameters<=0||model.approved!==true)return false;
 ids.add(model.id);digests.add(model.sha256);total+=model.parameters;
 if(!Number.isSafeInteger(total)||total>budget)return false;
 }
 return ids.has(requestedId);
}
