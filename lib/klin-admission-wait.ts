// Short, cancellable admission wait; not a durable queue.
// Only retry a definitive busy result before provider execution.
export type AdmissionResult<T>={state:"ready";value:T}|{state:"busy"}|{state:"unavailable"};
type WaitOptions={waitMs:number;signal?:AbortSignal;onWaiting?:()=>void;clock?:()=>number;sleep?:(ms:number,signal?:AbortSignal)=>Promise<void>};
function pause(ms:number,signal?:AbortSignal):Promise<void>{
 return new Promise(resolve=>{
  if(signal?.aborted){resolve();return;}
  const done=()=>{clearTimeout(timer);signal?.removeEventListener("abort",done);resolve();};
  const timer=setTimeout(done,ms);signal?.addEventListener("abort",done,{once:true});
 });
}
export async function waitForAdmission<T>(attempt:()=>Promise<AdmissionResult<T>>,opts:WaitOptions):Promise<AdmissionResult<T>|{state:"cancelled"}>{
 const clock=opts.clock??Date.now,sleep=opts.sleep??pause;
 const end=clock()+Math.min(12000,Math.max(0,opts.waitMs));let notified=false;
 for(let i=0;i<9;i++){
  if(opts.signal?.aborted)return {state:"cancelled"};
  const r=await attempt();
  if(r.state!=="busy")return r;
  const left=end-clock();if(left<=0||i===8)return r;
  if(!notified){notified=true;opts.onWaiting?.();}
  await sleep(Math.min(left,1000+Math.floor(Math.random()*500)),opts.signal);
  if(clock()>=end)return opts.signal?.aborted?{state:"cancelled"}:{state:"busy"};
 }
 return {state:"busy"};
}
