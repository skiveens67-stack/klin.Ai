import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";
import {createHash} from "node:crypto";
// Only curated, non-personal topics. A reviewer must inspect candidates before activation.
const topics=[
 ["dog","Dogs"],["cat","Cats"],["rabbit","Rabbits"],["horse","Horses"],["butterfly","Butterflies"],
 ["bird","Birds"],["duck","Ducks"],["squirrel","Squirrels"],["elephant","Elephants"],["giraffe","Giraffes"],
 ["flower","Flowers"],["rose","Roses"],["sunflower","Sunflowers"],["tree","Trees"],["forest","Forests"],
 ["mountain","Mountains"],["waterfall","Waterfalls"],["lake","Lakes"],["beach","Beaches"],["sunset","Sunsets"],
 ["apple","Apples"],["orange","Oranges (fruit)"],["strawberry","Strawberries"],["bicycle","Bicycles"],["train","Trains"]
];
const out="stock-candidates";await mkdir(out,{recursive:true});
const headers={"User-Agent":"KlinPhotoCatalog/1.0 (support@klin.help)"};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const allowed=new Map([["CC0","CC0 1.0"],["CC0 1.0","CC0 1.0"],["CC BY 4.0","CC BY 4.0"],["CC BY 3.0","CC BY 3.0"],["CC BY-SA 4.0","CC BY-SA 4.0"],["CC BY-SA 3.0","CC BY-SA 3.0"]]);
const plain=s=>String(s??"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim().slice(0,400);
const rows=[],seen=new Set();
for(const [topic] of topics){
 let count=0,continuation={},pages=0,found=0,eligible=0;const errors={http:0,metadata:0,download:0};
 while(count<20&&pages++<5){
  const q=new URLSearchParams({action:"query",format:"json",formatversion:"2",generator:"search",gsrsearch:topic+" \"AI-generated\"",gsrnamespace:"6",gsrlimit:"50",prop:"imageinfo",iiprop:"url|mime|size|sha1|extmetadata",...continuation});
  let result;
  try{const r=await fetch("https://commons.wikimedia.org/w/api.php?"+q,{headers,signal:AbortSignal.timeout(15000),redirect:"error"});if(!r.ok){console.log(topic+" search HTTP "+r.status);errors.http++;break}result=await r.json();if(result.error){console.log(topic+" search API "+String(result.error.code));errors.http++;break}}catch(e){console.log(topic+" search failed: "+String(e?.name??"Error"));errors.http++;break}
  for(const file of result.query?.pages??[]){
   if(count>=20||rows.length>=500)break;
   found++;const i=file.imageinfo?.[0],m=i?.extmetadata??{},provenance=plain([m.ImageDescription?.value,m.Artist?.value,m.Credit?.value].filter(Boolean).join(" ")),license=allowed.get(m.LicenseShortName?.value),author=plain(m.Artist?.value),licenseUrl=m.LicenseUrl?.value;
   if(!/\b(?:ai[- ]generated|generated (?:by|with|using) (?:ai|artificial intelligence|midjourney|dall.e|stable diffusion|flux)|midjourney|dall.e|stable diffusion)\b/i.test(provenance)||!i||!["image/jpeg","image/png","image/webp"].includes(i.mime)||!license||!author||!/^https:\/\/creativecommons\.org\/(?:licenses\/(?:by|by-sa)\/(?:3\.0|4\.0)|publicdomain\/zero\/1\.0)\/?$/.test(licenseUrl??"")||m.Restrictions?.value||i.size>12000000||i.width<400||i.height<400||i.width*i.height>25000000||!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(i.url??"")||!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(i.descriptionurl??"")||!i.sha1||seen.has(i.sha1)){errors.metadata++;continue;}
   eligible++;
   // Machine metadata is not a visual safety or realism verdict.
   try{
    const r=await fetch(i.url,{headers,signal:AbortSignal.timeout(15000),redirect:"error"});if(!r.ok||!r.body||!["image/jpeg","image/png","image/webp"].includes((r.headers.get("content-type")??"").split(";")[0])){errors.download++;continue;}
    const reader=r.body.getReader(),chunks=[];let size=0;
    for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>12000000){await reader.cancel();throw Error("Oversize")}chunks.push(x.value)}
    const raw=Buffer.concat(chunks);const digest=createHash("sha1").update(raw).digest("hex");if(seen.has(digest))continue;const image=await sharp(raw,{failOn:"warning",limitInputPixels:25000000}).rotate().resize({width:1200,height:1200,fit:"inside",withoutEnlargement:true}).jpeg({quality:85}).toBuffer();
    const id="stock-"+digest,localPath=id+".jpg";
    await writeFile(join(out,localPath),image);seen.add(i.sha1);seen.add(digest);rows.push({id,topic,title:plain(file.title?.replace(/^File:/,"").replace(/\.jpe?g$/i,"")),description:plain(m.ImageDescription?.value)||topic,author,license,licenseUrl,source:i.descriptionurl,url:i.url,localPath,sourceSha1:digest,assetSha256:createHash("sha256").update(image).digest("hex"),origin:"ai-generated",provenance,reviewed:false,photorealistic:false});
    count++;
   }catch{errors.download++;/* Invalid or unavailable images never count. */}
   await pause(250);
  }
  continuation=result.continue;if(!continuation)break;await pause(500);
 }
 console.log(topic+": "+count+" downloaded candidates; "+found+" results, "+eligible+" eligible; "+JSON.stringify(errors));
}
await writeFile(join(out,"candidates.json"),JSON.stringify(rows,null,2)+"\n");
await writeFile(join(out,"REVIEW.txt"),"Review every image for documented AI origin (not a camera photo), photorealism, relevance, child safety and reuse rights. Set reviewed and photorealistic true only after actual review. Copy only accepted JPGs and manifest entries into data/klin-stock/approved.json. No automatic activation.\n");
console.log("VERIFIED DOWNLOAD COUNT (not reviewed): "+rows.length);
if(rows.length<500)process.exitCode=1;
