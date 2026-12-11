export type FaceLensMode="selfie"|"surroundings"|"stationary";
export type FaceLens={position:number;pan:number;zoom:number};
type Point3=[number,number,number];

export function faceLensTarget(mode:FaceLensMode,position:number,direction:number,stationary:FaceLens,pan:number,zoom:number):FaceLens{
 if(mode==="stationary")return stationary;
 const showCity=mode==="surroundings";
 return {position:position+(showCity?Math.sign(direction)*3.6:0),pan,zoom:zoom*(showCity?.88:1)};
}

export function easeFaceLens(current:FaceLens,target:FaceLens,seconds:number):FaceLens{
 const blend=1-Math.exp(-Math.min(.1,Math.max(0,seconds))*8);
 const approach=(from:number,to:number,tolerance:number)=>Math.abs(to-from)<tolerance?to:from+(to-from)*blend;
 return {position:approach(current.position,target.position,.012),pan:approach(current.pan,target.pan,.08),zoom:approach(current.zoom,target.zoom,.004)};
}

export function cityProjection(lens:FaceLens,width:number,height:number){
 const angle=lens.pan*.005,cs=Math.cos(angle),sn=Math.sin(angle);
 const scale=Math.min(width/15,height/8)*lens.zoom;
 const view=([x,y,z]:Point3):Point3=>[(x-lens.position)*cs-(z-2)*sn,y,(z-2)*cs+(x-lens.position)*sn+14];
 const project=(point:Point3):[number,number]=>{
  const [x,y,z]=view(point),factor=scale*14/Math.max(4,z);
  return [width*.49+x*factor,height*.50+(3.35-y)*factor];
 };
 return {view,project,scale};
}
