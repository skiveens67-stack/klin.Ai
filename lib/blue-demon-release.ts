// A pure release-readiness contract. The future trusted publisher must populate
// this from reviewed, immutable assets and owner approvals, never client claims.
export type ReviewedPage={number:number;artSha256:string|null;letteringJaSha256:string|null;letteringEnSha256:string|null;reviewed:boolean;ageReviewPassed:boolean};
export type ReviewedChapter={number:number;pages:readonly ReviewedPage[]};
export type BlueDemonRelease={batchIndex:number;firstApprovedRelease:string|null;approvedManifestSha256:string|null;manifestSha256:string|null;chapters:readonly ReviewedChapter[];ownerApproved:boolean};
const digest=(s:string|null)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
export function blueDemonReleaseReadiness(batch:BlueDemonRelease,now:Date){
 const issues:string[]=[];
 const index=batch.batchIndex;
 const validIndex=Number.isSafeInteger(index)&&index>=0&&index<=100000;
 const first=batch.firstApprovedRelease;
 const start=typeof first==="string"&&/Z$/.test(first)?Date.parse(first):NaN;
 const time=validIndex?start+index*7*86400000:NaN;
 const scheduledAt=Number.isFinite(time)&&Math.abs(time)<=8640000000000000?new Date(time).toISOString():null;
 if(!scheduledAt)issues.push("Approved UTC release date missing or invalid");
 else if(!Number.isFinite(now.getTime())||time>now.getTime())issues.push("Release date has not arrived");
 if(!batch.ownerApproved||!digest(batch.manifestSha256)||batch.manifestSha256!==batch.approvedManifestSha256)issues.push("Exact manifest has not received owner approval");
 if(batch.chapters.length!==5)issues.push("Exactly five chapters required");
 for(let i=0;i<batch.chapters.length;i++){
  const c=batch.chapters[i];
  if(!validIndex||c.number!==index*5+i+1)issues.push("Chapter order invalid");
  if(c.pages.length<15)issues.push("Chapter "+c.number+" has fewer than 15 pages");
  for(let j=0;j<c.pages.length;j++){
   const p=c.pages[j];
   if(p.number!==j+1||!digest(p.artSha256)||!digest(p.letteringJaSha256)||!digest(p.letteringEnSha256)||!p.reviewed||!p.ageReviewPassed)issues.push("Chapter "+c.number+" page "+(j+1)+" lacks verified artwork, bilingual lettering or 15+ editorial review");
  }
 }
 return {ready:issues.length===0,scheduledAt,issues};
}
