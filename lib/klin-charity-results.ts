export type CharityRank={charity_id:string;name:string;category:string;draw_order:number;votes:number};
const categories=["homeless","animal","children"];
export function easternDate(now:Date){
 if(!Number.isFinite(now.getTime()))throw Error("Invalid date");
 const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 return ["year","month","day"].map(k=>p.find(x=>x.type===k)!.value).join("-");
}
export function validatedRanks(rows:readonly CharityRank[]){
 if(!Array.isArray(rows)||rows.length!==30||new Set(rows.map(x=>x.charity_id)).size!==30||new Set(rows.map(x=>x.draw_order)).size!==30||rows.some(x=>!x||typeof x.charity_id!=="string"||!x.charity_id||typeof x.name!=="string"||!x.name.trim()||!categories.includes(x.category)||!Number.isInteger(x.draw_order)||x.draw_order<0||x.draw_order>29||!Number.isSafeInteger(x.votes)||x.votes<0)||categories.some(c=>rows.filter(x=>x.category===c).length!==10))return null;
 return [...rows].sort((a,b)=>b.votes-a.votes||a.draw_order-b.draw_order);
}
export function publishedCharityResults(year:number,today:string,christmasRows:readonly CharityRank[],finalRows:readonly CharityRank[]){
 if(!Number.isInteger(year)||year<2026||year>9999||!/^\d{4}-\d{2}-\d{2}$/.test(today))throw Error("Invalid election date");
 const christmas=today>=year+"-12-25"?validatedRanks(christmasRows):null;
 const final=today>year+"-12-31"?validatedRanks(finalRows):null;
 return {year,christmas:christmas?categories.flatMap(c=>christmas.filter(x=>x.category===c).slice(0,5)):null,winners:final?final.filter((x,i)=>final.findIndex(y=>y.category===x.category)===i).map((x,i)=>({...x,place:i+1})):null};
}
