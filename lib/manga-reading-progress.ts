export type ReadingPosition={chapter:number;page:number};
export type ReadingPrefs={position:ReadingPosition;language:"ja"|"en-US";bookmarks:string[];visited:string[];zoom:100|125|150;animate:boolean;paper:"light"|"sepia"|"dark"};
export const DEFAULT_READING_PREFS:ReadingPrefs={position:{chapter:0,page:0},language:"ja",bookmarks:[],visited:[],zoom:100,animate:true,paper:"light"};
export function validPosition(p:unknown,counts:readonly number[]):p is ReadingPosition{
 if(!p||typeof p!=="object")return false;
 const {chapter,page}=p as ReadingPosition;
 return Number.isInteger(chapter)&&chapter>=0&&chapter<counts.length&&Number.isInteger(page)&&page>=0&&page<counts[chapter];
}
export function positionKey(p:ReadingPosition){return p.chapter+":"+p.page;}
export function parsePositionKey(key:string,counts:readonly number[]):ReadingPosition|null{
 if(!/^\d+:\d+$/.test(key))return null;
 const [chapter,page]=key.split(":").map(Number),p={chapter,page};
 return validPosition(p,counts)&&positionKey(p)===key?p:null;
}
export function adjacentPage(p:ReadingPosition,delta:1|-1,counts:readonly number[]):ReadingPosition|null{
 if(!validPosition(p,counts))return null;
 if(delta===1){if(p.page+1<counts[p.chapter])return {chapter:p.chapter,page:p.page+1};if(p.chapter+1<counts.length)return {chapter:p.chapter+1,page:0};}
 else{if(p.page>0)return {chapter:p.chapter,page:p.page-1};if(p.chapter>0)return {chapter:p.chapter-1,page:counts[p.chapter-1]-1};}
 return null;
}
export function readPreferences(input:unknown,counts:readonly number[]):ReadingPrefs{
 const p=input&&typeof input==="object"?input as Partial<ReadingPrefs>:{};
 const keys=(x:unknown)=>Array.isArray(x)?[...new Set(x.filter((k):k is string=>typeof k==="string"&&parsePositionKey(k,counts)!==null))].slice(0,counts.reduce((a,b)=>a+b,0)):[];
 return {position:validPosition(p.position,counts)?p.position:{chapter:0,page:0},language:p.language==="en-US"?"en-US":"ja",bookmarks:keys(p.bookmarks),visited:keys(p.visited),zoom:p.zoom===125||p.zoom===150?p.zoom:100,animate:p.animate!==false,paper:p.paper==="sepia"||p.paper==="dark"?p.paper:"light"};
}
