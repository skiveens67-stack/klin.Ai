export const MOTION_FAMILIES=["idle","walk","run","wave","dance","glide","jump","sit","think","point","spin","pet","nod","shake","shrug","bow","clap","stretch","salute","crossarms","hips","lookaround"] as const;
export const MOTION_COUNT=MOTION_FAMILIES.length*5*5*4;
export function robotMotionClip(index:number){
 const i=Math.max(0,Math.min(MOTION_COUNT-1,Math.trunc(Number.isFinite(index)?index:0)));
 const family=MOTION_FAMILIES[Math.floor(i/100)];
 const pace=i%5,reach=Math.floor(i/5)%5,style=Math.floor(i/25)%4;
 return {id:i,family,pace:[.72,.86,1,1.14,1.28][pace],reach:[.65,.82,1,1.14,1.28][reach],style,phase:style*Math.PI/5};
}
export function motionIndex(family:string,variant:number){
 const i=MOTION_FAMILIES.findIndex(f=>f===family);return Math.max(0,i)*100+((Math.trunc(Number.isFinite(variant)?variant:0)%100)+100)%100;
}
