import {createHmac,randomUUID,timingSafeEqual} from "node:crypto";
export function portalOrigin(s:string|undefined){
 return s&&/^https:\/\/[a-z0-9]+--3000--preview\.chatgpt\.site$/.test(s)?s:null;
}
function mac(body:string,secret:string){return createHmac("sha256",secret).update("pair-v1:"+body).digest("base64url");}
export function signPairing(origin:string,portal:string,secret:string){
 const body=Buffer.from(JSON.stringify({origin,portal,expires:Date.now()+90000,id:randomUUID()})).toString("base64url");
 return body+"."+mac(body,secret);
}
export function verifyPairing(token:unknown,origin:unknown,portal:string,secret:string){
 if(!/^[a-f0-9]{64}$/.test(secret)||typeof token!=="string"||token.length>1800||typeof origin!=="string"||!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin))return null;
 const parts=token.split(".");
 if(parts.length!==2)return null;
 const expected=Buffer.from(mac(parts[0],secret)),given=Buffer.from(parts[1]);
 if(expected.length!==given.length||!timingSafeEqual(expected,given))return null;
 try{
  const p=JSON.parse(Buffer.from(parts[0],"base64url").toString());
  return p.origin===origin&&p.portal===portal&&Number.isSafeInteger(p.expires)&&p.expires>Date.now()&&p.expires<=Date.now()+90000?p:null;
 }catch{return null;}
}
