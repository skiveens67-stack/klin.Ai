// Pure helpers. Limits apply per warm process, NOT across regions or deployments.
export function boundedInteger(value:string|undefined,fallback:number,min:number,max:number){
 const n=Number(value);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:fallback;
}
export function createProviderGate(limit:number,clock:()=>number=Date.now){
 if(!Number.isSafeInteger(limit)||limit<1)throw Error("Invalid capacity limit");
 let active=0,blockedUntil=0;
 return {
  acquire(){
   if(clock()<blockedUntil||active>=limit)return null;
   active++;let released=false;
   return ()=>{if(!released){released=true;active--;}};
  },
  backoff(retryAfter:string|null){
   const n=retryAfter&&/^\d{1,6}$/.test(retryAfter)?Number(retryAfter):5;
   blockedUntil=Math.max(blockedUntil,clock()+Math.min(60,Math.max(2,n))*1000);
  },
  state(){return {active,blockedUntil,limit};}
 };
}
export function boundedHistory<T extends {content:string}>(newestFirst:readonly T[],budget=32000,perMessage=8000):T[]{
 let remaining=budget;const result:T[]=[];
 for(const item of newestFirst){
  if(remaining<=0)break;
  const content=item.content.slice(0,Math.min(perMessage,remaining));
  if(content){result.push({...item,content});remaining-=content.length;}
 }
 return result.reverse();
}
export function shouldReadOldChats(query:string){
 // Do not fetch old conversations for greetings or tiny acknowledgments.
 return !/^(?:hi|hey|hello|thanks|thank you|ok|okay|yes|no|sure|good morning|good night)[!.? ]*$/i.test(query.trim());
}
