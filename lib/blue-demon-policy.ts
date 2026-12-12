export const BLUE_DEMON_BATCH_SIZE=5;
export const BLUE_DEMON_RELEASE_INTERVAL_DAYS=7;
export type ChapterRating="16+"|"18+";
export function weeklyBatchDate(firstApprovedRelease:string|null,batchIndex:number):string|null{
 if(!firstApprovedRelease||!Number.isSafeInteger(batchIndex)||batchIndex<0)return null;
 const t=Date.parse(firstApprovedRelease)+batchIndex*BLUE_DEMON_RELEASE_INTERVAL_DAYS*86400000;
 if(!Number.isFinite(t)||Math.abs(t)>8640000000000000)return null;
 return new Date(t).toISOString();
}
export function canPreviewManga(rating:ChapterRating,adultVerified:boolean){return rating==="16+"||adultVerified===true;}
export function canPublishManga(approvedReleaseAt:string|null,mediaReviewed:boolean,now:Date){
 if(!approvedReleaseAt||!mediaReviewed)return false;
 const t=Date.parse(approvedReleaseAt);return Number.isFinite(t)&&t<=now.getTime();
}
