export const CITY_LOTS=2048;
export const LOT_WIDTH=18;
export const CITY_DESTINATIONS={home:0,kitchen:-5,door:6,street:12,neighbor:24,park:42,work:60,cafe:78,library:96,shop:114,college:132,grandparents:150,friends:168,family:186,lily:204,bedroom:-2} as const;
export type CityDestination=keyof typeof CITY_DESTINATIONS;
export const CITY_MIN=-6,CITY_MAX=(CITY_LOTS-1)*LOT_WIDTH+12;
const districtLots=["home","neighbor","park","work","cafe","library","shop","college","grandparents","friends","family","lily","house","house"] as const;
export function cityLot(index:number){
 const i=Math.min(CITY_LOTS-1,Math.max(0,Math.trunc(Number.isFinite(index)?index:0)));
 const hash=(n:number)=>((Math.imul(n+1,2654435761)>>>0)%997)/997;
 const knownKind=i<districtLots.length?districtLots[i]:undefined;
 return {id:i,x:i*LOT_WIDTH,kind:knownKind??(["house","park","office","shop","garden","plaza","studio","library"] as const)[i%8],width:7+hash(i)*5,height:2.8+hash(i+101)*6,depth:3+hash(i+201)*3,color:["#d2bca4","#aebec8","#b3c3a5","#b2a6bc","#c5b0a6","#b5c7d2","#c1bda9","#9caebd"][i%8],seed:i};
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
export function cityName(x:number){if(x< -2)return "Home · kitchen";if(x<-.5)return "Home · bedroom";if(x<7)return "Home";if(x<16)return "Residential street";const n=Math.round(x/LOT_WIDTH),lot=cityLot(n);const names=["Home","Neighbor's house","City park","Klin's workplace","Café","Library","Shops","Klin College","Grandparents’ house","Friends’ house","Family home","Lily’s residence","Max’s residence","Ivy’s residence"];return names[n]??lot.kind+" · block "+(n+1);}
export function cityTargetFor(text:string):CityDestination|null{
 const t=text.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^(?:hey\s+)?(?:klin|klinie)[, ]+\s*/,"").replace(/^please\s+/,"");
 const m:Record<string,CityDestination>={"go home":"home","go to your house":"home","go to the kitchen":"kitchen","open your door":"door","open the door":"door","go outside":"street","go to the park":"park","go to work":"work","go to your neighbor":"neighbor","say hi to your neighbors":"neighbor","go to the cafe":"cafe","go to the café":"cafe","go to the library":"library","go shopping":"shop","go to college":"college","go to school":"college","go to class":"college","go to your college":"college","visit your grandma":"grandparents","visit your grandpa":"grandparents","visit your grandparents":"grandparents","visit your friends":"friends","meet lily":"college","visit lily":"lily","go to bed":"bedroom","go to your bedroom":"bedroom","visit your family":"family"};
 return Object.hasOwn(m,t)?m[t]:null;
}
// Explicit, narrow conversational boundary; not a claim of actual feelings. Never classify ordinary disagreement, distress or help-seeking as abuse.
export function callBoundary(text:string):boolean{
 const t=text.toLowerCase().trim().replace(/[.!?]+$/,"");
 return /^(?:(?:klin|klinie)[, ]+)?(?:i am going to (?:hurt|kill|destroy) you|i will (?:hurt|kill|destroy) you|shut up you (?:worthless|stupid) (?:robot|machine)|you are a worthless (?:robot|machine))$/.test(t);
}

export const KLIN_OUTFITS=["casual","college","work","sports","pajamas","formal","jacket"] as const;
export type KlinOutfit=typeof KLIN_OUTFITS[number];
export type FaceWorldSnapshot={position:number;target:number;outfit:KlinOutfit;autoOutfit:boolean;routineEnabled:boolean};
export function faceWorldStorageKey(accountId:string|undefined){
 return accountId&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)?"klin-face-world-v1:"+accountId.toLowerCase():null;
}
export function parseFaceWorldSnapshot(raw:string|null):FaceWorldSnapshot|null{
 if(!raw||raw.length>500)return null;
 try{
  const data=JSON.parse(raw) as Partial<FaceWorldSnapshot>|null;
  if(!data||typeof data.position!=="number"||typeof data.target!=="number"||!Number.isFinite(data.position)||!Number.isFinite(data.target)||
     data.position<CITY_MIN||data.position>CITY_MAX||data.target<CITY_MIN||data.target>CITY_MAX||
     !data.outfit||!KLIN_OUTFITS.includes(data.outfit)||typeof data.autoOutfit!=="boolean"||typeof data.routineEnabled!=="boolean")return null;
  return {position:data.position,target:data.target,outfit:data.outfit,autoOutfit:data.autoOutfit,routineEnabled:data.routineEnabled};
 }catch{return null}
}
export function dailyOutfit(hour:number,destination:CityDestination|"other"):KlinOutfit{
 if(destination==="college")return "college";
 if(destination==="work")return "work";
 if(destination==="park")return "sports";
 if(destination==="home"||destination==="kitchen"||destination==="bedroom"){if(hour>=21||hour<6)return "pajamas";}
 return "casual";
}
export function outfitAt(position:number,target:number,hour:number):KlinOutfit{
 const destination=(Object.keys(CITY_DESTINATIONS) as CityDestination[]).find(key=>CITY_DESTINATIONS[key]===target)||"other";
 return dailyOutfit(hour,position<=6?destination:Math.abs(position-target)<1?destination:"other");
}

export function cityDaylight(hour:number){
 const h=((hour%24)+24)%24;
 return h<5||h>=21?"night":h<7?"sunrise":h<12?"morning":h<17?"afternoon":h<19?"sunset":"evening";
}
export function cityRoutine(hour:number,weekday:number):{destination:CityDestination;activity:string}{
 const weekend=weekday===0||weekday===6;
 if(hour<6||hour>=22)return {destination:"bedroom",activity:"Getting some sleep"};
 if(hour<8)return {destination:"kitchen",activity:"Having breakfast"};
 if(hour<12)return weekend?{destination:"park",activity:"Walking the dog"}:{destination:"college",activity:"Attending college classes"};
 if(hour<14)return {destination:"cafe",activity:"Lunch break"};
 if(hour<17)return weekend?{destination:"grandparents",activity:"Visiting grandparents"}:{destination:"library",activity:"Studying"};
 if(hour<19)return weekend?{destination:"friends",activity:"Meeting friends"}:{destination:"work",activity:"Part-time work"};
 if(hour<21)return weekday===3||weekday===0?{destination:"family",activity:"Visiting family"}:{destination:"home",activity:"Relaxing at home"};
 return {destination:"bedroom",activity:"Getting ready for bed"};
}
export const CITY_PEOPLE=[
 {id:"mom",name:"Mom",role:"Mother",home:186,day:96,scale:1.1,outfit:"casual",line:"Hi! Dinner is ready."},
 {id:"dad",name:"Dad",role:"Father",home:188,day:60,scale:1.17,outfit:"work",line:"How are classes going?"},
 {id:"grandma",name:"Grandma",role:"Grandmother",home:149,day:150,scale:.92,outfit:"formal",line:"Nice to see you, Klin."},
 {id:"grandpa",name:"Grandpa",role:"Grandfather",home:152,day:151,scale:1.03,outfit:"jacket",line:"How about a walk later?"},
 {id:"milo",name:"Milo",role:"Brother",home:185,day:24,scale:.76,outfit:"sports",line:"Want to play later?"},
 {id:"nora",name:"Nora",role:"Sister",home:183,day:42,scale:.83,outfit:"casual",line:"Hey, Klin!"},
 {id:"lily",name:"Lily",role:"College friend and crush",home:204,day:132,scale:.98,outfit:"college",line:"Hi, Klin! See you in class."},
 {id:"max",name:"Max",role:"College friend",home:222,day:132,scale:1,outfit:"college",line:"Ready to study?"},
 {id:"ivy",name:"Ivy",role:"Friend",home:240,day:96,scale:.97,outfit:"jacket",line:"Good to see you!"},
 {id:"neighbor",name:"Rex",role:"Neighbor",home:24,day:24,scale:1,outfit:"casual",line:"Hi, neighbor!"}
] as const;
const residentHours={mom:[9,17],dad:[7,16],grandma:[10,15],grandpa:[8,14],milo:[11,16],nora:[10,17],lily:[9,16],max:[8,15],ivy:[10,19],neighbor:[8,17]} as const;
export type RobotDesign={shell:string;trim:string;eye:string;headWidth:number;headHeight:number;bodyWidth:number;visorShape:number;antenna:"pair"|"short"|"center"|"none"};
export const CITY_ROBOT_DESIGNS:Record<typeof CITY_PEOPLE[number]["id"],RobotDesign>={
 mom:{shell:"#e0c7af",trim:"#8a6269",eye:"#ffd1ae",headWidth:1.07,headHeight:.80,bodyWidth:1.05,visorShape:.87,antenna:"short"},
 dad:{shell:"#b1b9c1",trim:"#4d6774",eye:"#c9efe9",headWidth:1.16,headHeight:.85,bodyWidth:1.17,visorShape:.43,antenna:"none"},
 grandma:{shell:"#dfccdd",trim:"#795d8d",eye:"#f5d7ff",headWidth:1.05,headHeight:.93,bodyWidth:1.04,visorShape:.86,antenna:"center"},
 grandpa:{shell:"#d4c086",trim:"#79694f",eye:"#fff0b3",headWidth:.90,headHeight:1.12,bodyWidth:1.13,visorShape:.40,antenna:"short"},
 milo:{shell:"#acd8aa",trim:"#547e55",eye:"#dbffae",headWidth:1.12,headHeight:1.04,bodyWidth:.87,visorShape:.83,antenna:"center"},
 nora:{shell:"#e9b4a6",trim:"#a16a5c",eye:"#ffe2c8",headWidth:.87,headHeight:1.1,bodyWidth:.88,visorShape:.68,antenna:"pair"},
 lily:{shell:"#e3c5dc",trim:"#886286",eye:"#ffe6ff",headWidth:.94,headHeight:1.02,bodyWidth:.88,visorShape:.77,antenna:"short"},
 max:{shell:"#a9b8dc",trim:"#495a8c",eye:"#dcddff",headWidth:1.18,headHeight:.76,bodyWidth:1.12,visorShape:.47,antenna:"pair"},
 ivy:{shell:"#bfd4ba",trim:"#597d6e",eye:"#e2ffda",headWidth:.85,headHeight:1.12,bodyWidth:.91,visorShape:.94,antenna:"center"},
 neighbor:{shell:"#d4b084",trim:"#8b603e",eye:"#ffe5a2",headWidth:1.15,headHeight:.82,bodyWidth:1.16,visorShape:.48,antenna:"none"},
};
export function residentTarget(person:typeof CITY_PEOPLE[number],hour:number,weekday=1){
 const [start,end]=residentHours[person.id];
 const weekend=weekday===0||weekday===6;
 if(weekend&&(person.id==="lily"||person.id==="max"))return hour>=13&&hour<16?CITY_DESTINATIONS.cafe:person.home;
 return hour>=start&&hour<end?person.day:person.home;
}
