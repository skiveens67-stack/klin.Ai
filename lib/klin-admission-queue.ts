// Local synthetic queue. Actual distributed admission requires an atomic shared backend.
type Tier="free"|"paid"|"priority";
type Job={id:string;tier:Tier;enqueuedAt:number};
const weights=["priority","paid","priority","free","paid","priority"] as const;
const validId=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function createAdmissionQueue(config:{verifiedSlots:number;maxQueued:number;leaseMs:number;clock?:()=>number}){
 if(!Number.isSafeInteger(config.verifiedSlots)||config.verifiedSlots<1||config.verifiedSlots>71429||!Number.isSafeInteger(config.maxQueued)||config.maxQueued<1||config.maxQueued>100000||!Number.isSafeInteger(config.leaseMs)||config.leaseMs<1000||config.leaseMs>300000)throw Error("Invalid verified limits");
 const clock=config.clock??Date.now,queues:Record<Tier,Job[]>={free:[],paid:[],priority:[]},active=new Map<string,{job:Job;expires:number}>(),seen=new Set<string>();let cursor=0;
 const now=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<0||n>Number.MAX_SAFE_INTEGER-config.leaseMs)throw Error("Invalid clock");return n;};
 const waiting=()=>queues.free.length+queues.paid.length+queues.priority.length;
 return {
  enqueue(id:string,tier:Tier){
   if(!validId(id)||!Object.hasOwn(queues,tier))throw Error("Invalid job");
   if(seen.has(id))return {state:"duplicate"} as const;
   if(waiting()>=config.maxQueued||seen.size>=200000)return {state:"backpressure"} as const;
   const enqueuedAt=now();seen.add(id);queues[tier].push({id,tier,enqueuedAt});return {state:"queued",queued:waiting()} as const;
  },
  admit(){
   const t=now();if(active.size>=config.verifiedSlots)return null;
   for(let i=0;i<weights.length;i++){const tier=weights[cursor++%weights.length],job=queues[tier].shift();if(job){const lease={job,expires:t+config.leaseMs};active.set(job.id,lease);return {job:{...job},expires:lease.expires};}}
   return null;
  },
  // An expired lease remains occupied until trusted worker termination is confirmed.
  release(id:string,workerStopped:boolean){return workerStopped===true&&active.delete(id);},
  cancelQueued(id:string){for(const q of Object.values(queues)){const i=q.findIndex(j=>j.id===id);if(i!==-1){q.splice(i,1);return true;}}return false;},
  status(){const t=now();return {queued:waiting(),active:active.size,expired:[...active.values()].filter(x=>x.expires<=t).length,verifiedSlots:config.verifiedSlots,live:false};}
 };
}
