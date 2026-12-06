// Browser-only arithmetic. No HTTP, account creation, SMTP, credentials or provider calls.
export const DURATION=300;
export const TARGET=3009000;
export type Snapshot={second:number;active:number;created:number;expired:number;accepted:number;rejected:number;served:number;queue:number;peakQueue:number;stopSecond:number|null;firstRejected:number|null;level:number};
export const initial=():Snapshot=>({second:0,active:0,created:0,expired:0,accepted:0,rejected:0,served:0,queue:0,peakQueue:0,stopSecond:null,firstRejected:null,level:0});
export function snapshot(seconds:number):Snapshot{
 const n=Math.max(0,Math.min(DURATION,Math.floor(seconds)||0));const s=initial();let streak=0;
 for(let t=1;t<=n;t++){
  s.second=t;
  if(t<DURATION&&t%4===0&&s.stopSecond===null){const add=Math.min(50000,TARGET-s.created);s.active+=add;s.created+=add;}
  if(t===DURATION){s.expired+=s.active;s.active=0;}
  const requests=Math.floor(s.active/100),admitted=Math.min(requests,2000-s.queue),rejected=requests-admitted;
  s.queue+=admitted;s.peakQueue=Math.max(s.peakQueue,s.queue);s.accepted+=admitted;s.rejected+=rejected;
  if(rejected&&s.firstRejected===null)s.firstRejected=t;
  s.level=(requests>0&&rejected/requests>0.05)||s.queue>=1800?3:rejected?2:s.queue>0?1:0;
  streak=s.level>=3?streak+1:0;
  const done=Math.min(s.queue,1200);s.queue-=done;s.served+=done;
  if(streak>=3&&s.stopSecond===null){s.stopSecond=t;s.expired+=s.active;s.active=0;}
 }
 return s;
}
