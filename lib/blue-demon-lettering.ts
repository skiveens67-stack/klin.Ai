export type BubblePlacement={x:number;y:number;width:number};
export function safePlacement(input:unknown):BubblePlacement{
 const p=input&&typeof input==="object"?input as Partial<BubblePlacement>:{};
 const number=(x:unknown,d:number,min:number,max:number)=>typeof x==="number"&&Number.isFinite(x)?Math.min(max,Math.max(min,x)):d;
 const width=number(p.width,46,20,90);
 return {x:number(p.x,5,0,100-width),y:number(p.y,12,0,85),width};
}
export function placementKey(chapter:number,page:number,language:"ja"|"en-US",line:number){return chapter+":"+page+":"+language+":"+line;}
