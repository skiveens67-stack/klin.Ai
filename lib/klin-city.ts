export const CITY_LOTS=2048;
export const LOT_WIDTH=18;
export const CITY_DESTINATIONS={home:0,kitchen:-5,door:6,street:12,neighbor:24,park:42,work:60,cafe:78,library:96,shop:114,college:132} as const;
export type CityDestination=keyof typeof CITY_DESTINATIONS;
export const CITY_MIN=-6,CITY_MAX=(CITY_LOTS-1)*LOT_WIDTH+12;
export function cityLot(index:number){
 const i=Math.min(CITY_LOTS-1,Math.max(0,Math.trunc(Number.isFinite(index)?index:0)));
 const hash=(n:number)=>((Math.imul(n+1,2654435761)>>>0)%997)/997;
 return {id:i,x:i*LOT_WIDTH,kind:i===0?"home":i===1?"neighbor":i===2?"park":i===3?"work":i===4?"cafe":i===5?"library":i===6?"shop":i===7?"college":(["house","park","office","shop","garden","plaza","studio","library"] as const)[i%8],width:7+hash(i)*5,height:2.8+hash(i+101)*6,depth:3+hash(i+201)*3,color:["#d2bca4","#aebec8","#b3c3a5","#b2a6bc","#c5b0a6","#b5c7d2","#c1bda9","#9caebd"][i%8],seed:i};
}
export function advanceCity(position:number,target:number,seconds:number){
 const p=Math.min(CITY_MAX,Math.max(CITY_MIN,Number.isFinite(position)?position:0)),goal=Math.min(CITY_MAX,Math.max(CITY_MIN,Number.isFinite(target)?target:p));
 const dt=Math.min(.1,Math.max(0,Number.isFinite(seconds)?seconds:0)),delta=goal-p;
 return p+Math.sign(delta)*Math.min(Math.abs(delta),4*dt);
}
export function doorAmount(position:number,target:number){
 if((position<6&&target>=6)||(position>6&&target<=6))return Math.max(0,Math.min(1,1-Math.abs(position-6)/3));
 return Math.max(0,1-Math.abs(position-6)/2);
}
export function cityName(x:number){if(x< -2)return "Home · kitchen";if(x<7)return "Home";if(x<16)return "Residential street";const n=Math.round(x/LOT_WIDTH),lot=cityLot(n);return n===1?"Neighbor's house":n===2?"City park":n===3?"Klin's workplace":n===4?"Café":n===5?"Library":n===6?"Shops":n===7?"Klin College":lot.kind+" · block "+(n+1);}
export function cityTargetFor(text:string):CityDestination|null{
 const t=text.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^(?:hey\s+)?(?:klin|klinie)[, ]+\s*/,"").replace(/^please\s+/,"");
 const m:Record<string,CityDestination>={"go home":"home","go to your house":"home","go to the kitchen":"kitchen","open your door":"door","open the door":"door","go outside":"street","go to the park":"park","go to work":"work","go to your neighbor":"neighbor","say hi to your neighbors":"neighbor","go to the cafe":"cafe","go to the café":"cafe","go to the library":"library","go shopping":"shop","go to college":"college","go to school":"college","go to class":"college","go to your college":"college"};
 return Object.hasOwn(m,t)?m[t]:null;
}
// Explicit, narrow conversational boundary; not a claim of actual feelings. Never classify ordinary disagreement, distress or help-seeking as abuse.
export function callBoundary(text:string):boolean{
 const t=text.toLowerCase().trim().replace(/[.!?]+$/,"");
 return /^(?:(?:klin|klinie)[, ]+)?(?:i am going to (?:hurt|kill|destroy) you|i will (?:hurt|kill|destroy) you|shut up you (?:worthless|stupid) (?:robot|machine)|you are a worthless (?:robot|machine))$/.test(t);
}

export const KLIN_OUTFITS=["casual","college","work","sports","pajamas","formal","jacket"] as const;
export type KlinOutfit=typeof KLIN_OUTFITS[number];
export function dailyOutfit(hour:number,destination:CityDestination|"other"):KlinOutfit{
 if(destination==="college")return "college";
 if(destination==="work")return "work";
 if(destination==="park")return "sports";
 if(destination==="home"||destination==="kitchen"){if(hour>=21||hour<6)return "pajamas";}
 return "casual";
}
export function outfitAt(position:number,target:number,hour:number):KlinOutfit{
 const destination=(Object.keys(CITY_DESTINATIONS) as CityDestination[]).find(key=>CITY_DESTINATIONS[key]===target)||"other";
 return dailyOutfit(hour,position<=6?destination:Math.abs(position-target)<1?destination:"other");
}
