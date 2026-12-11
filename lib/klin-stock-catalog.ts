export type StockPhoto={id:string;title:string;description:string;author:string;license:string;licenseUrl:string;source:string;url:string;localPath?:string;assetSha256?:string;topic:string;aliases?:string[];origin:"ai-generated";provenance:string;reviewed:true;photorealistic:true;sourceSha1:string};
const licenses:Record<string,string>={"CC0 1.0":"https://creativecommons.org/publicdomain/zero/1.0/","CC BY 4.0":"https://creativecommons.org/licenses/by/4.0/","CC BY 3.0":"https://creativecommons.org/licenses/by/3.0/","CC BY-SA 4.0":"https://creativecommons.org/licenses/by-sa/4.0/","CC BY-SA 3.0":"https://creativecommons.org/licenses/by-sa/3.0/"};
const str=(x:unknown,max:number):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
function fixedUrl(x:unknown,host:string,path:string){if(!str(x,2000))return false;try{const u=new URL(x);return u.protocol==="https:"&&u.hostname===host&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.startsWith(path)}catch{return false}}
const topic=(v:unknown)=>str(v,100)&&/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/.test(v);
export function validateStockCatalog(input:unknown):StockPhoto[]{
 if(!Array.isArray(input)||input.length>1000)return [];
 const result:StockPhoto[]=[],seen=new Set<string>();
 for(const p of input){
  if(!p||typeof p!=="object"||!str(p.id,46)||!/^stock-[a-f0-9]{40}$/.test(p.id)||seen.has(p.id)||p.sourceSha1!==p.id.slice(6)||p.origin!=="ai-generated"||p.reviewed!==true||p.photorealistic!==true||!str(p.provenance,2000)||p.provenance.trim().length<=10||!topic(p.topic)||!str(p.title,400)||!str(p.description,1000)||!str(p.author,400)||!str(p.license,30)||!Object.hasOwn(licenses,p.license)||p.licenseUrl!==licenses[p.license]||!fixedUrl(p.source,"commons.wikimedia.org","/wiki/File:")||!fixedUrl(p.url,"upload.wikimedia.org","/wikipedia/commons/"))continue;
  if(p.localPath!==undefined&&(p.localPath!==p.id+".jpg"||typeof p.assetSha256!=="string"||! /^[a-f0-9]{64}$/.test(p.assetSha256)))continue;
  if(p.aliases!==undefined&&(!Array.isArray(p.aliases)||p.aliases.length>20||p.aliases.some((a:unknown)=>!topic(a))))continue;
  seen.add(p.id);result.push(p as StockPhoto);
 }
 return result;
}
