// Preview only; client simulation, not ad billing or server tracking.
export function nextInterval(random=Math.random){return 10+Math.min(5,Math.max(0,Math.floor(random()*6)))}
export function advance(s,interval=nextInterval()){
 if(s.ad)return s;
 const count=s.count+1;
 return count>=s.threshold?{...s,index:s.index+1,count:0,threshold:interval,ad:true}:{...s,index:s.index+1,count};
}
export function skip(s){return {...s,ad:false}}
