// Pure metadata and bounded synthetic fixture utilities. No authentication or network access.
export const WORKERS=50,MAX_CLONES_PER_WORKER=5000,MAX_VIRTUAL_USERS=WORKERS*MAX_CLONES_PER_WORKER;
export function recordingLabel(entry,pageNumber,kind="test",result=entry.status){
 if(!/^qa-(0[1-9]|[1-4][0-9]|50)$/.test(entry.id)||!Number.isSafeInteger(entry.cycle)||entry.cycle<0||!Number.isInteger(pageNumber)||pageNumber<1||!["test","review"].includes(kind)||!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(entry.runId))throw Error("Invalid recording metadata");
 const slug=(v,max)=>String(v).toUpperCase().replace(/[^A-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,max)||"UNKNOWN";
 return [entry.id.toUpperCase(),slug(entry.feature,40),entry.runId,"CYCLE-"+String(entry.cycle).padStart(4,"0"),kind.toUpperCase(),slug(result,24),"PAGE-"+String(pageNumber).padStart(2,"0")].join("_")+".webm";
}
export function cloneId(worker,clone){
 if(!Number.isInteger(worker)||worker<1||worker>WORKERS||!Number.isInteger(clone)||clone<1||clone>MAX_CLONES_PER_WORKER)throw Error("Clone limit exceeded");
 return "qa-"+String(worker).padStart(2,"0")+"-virtual-"+String(clone).padStart(4,"0");
}
export function peerMessages(cycle){
 if(!Number.isSafeInteger(cycle)||cycle<0)throw Error("Invalid cycle");
 return Array.from({length:WORKERS},(_,i)=>({from:"qa-"+String(i+1).padStart(2,"0"),to:"qa-"+String((i+1)%WORKERS+1).padStart(2,"0"),cycle,kind:"synthetic-peer-check",text:"Compare fixture chat checks and report aggregate observations only."}));
}
