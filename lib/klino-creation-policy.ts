// Klino internal creation planning only. No external provider call, wallet change,
// generation, storage, or live entitlement activation is performed by this module.
export const KLINO_VIDEO_POLICY={imageCreditsPerSecond:1,framesPerSecond:24,minimumSeconds:3,liveEnabled:false} as const;
export function quoteKlinoVideo(input:{imageBalance:number;seconds:number;maxClipSeconds:number;hasExistingImage:boolean;verifiedInfinitePurchase?:boolean}){
 const {imageBalance,seconds,maxClipSeconds,hasExistingImage}=input;
 if(!Number.isSafeInteger(imageBalance)||imageBalance<0||!Number.isSafeInteger(seconds)||!Number.isSafeInteger(maxClipSeconds)||maxClipSeconds<3||maxClipSeconds>15||seconds<3||seconds>maxClipSeconds||typeof hasExistingImage!=="boolean")throw Error("Invalid Klino video request");
 const imageCredits=seconds*KLINO_VIDEO_POLICY.imageCreditsPerSecond+(hasExistingImage?0:1);
 const infinite=input.verifiedInfinitePurchase===true;
 return {eligible:infinite||imageBalance>=imageCredits,imageCredits,videoCredits:0,frames:seconds*KLINO_VIDEO_POLICY.framesPerSecond,remainingImageCredits:infinite?imageBalance:Math.max(0,imageBalance-imageCredits),requiresSeparateGemAuthorization:true,liveEnabled:false as const};
}
// This is a workload budget estimate, not a benchmark or a measured provider quota.
export function klinoDailyImageUnits(stillImages:number,videos:number,averageVideoSeconds:number){
 if(![stillImages,videos,averageVideoSeconds].every(n=>Number.isSafeInteger(n)&&n>=0)||averageVideoSeconds<3||averageVideoSeconds>15)throw Error("Invalid daily workload");
 const units=stillImages+videos*averageVideoSeconds*KLINO_VIDEO_POLICY.imageCreditsPerSecond;
 if(!Number.isSafeInteger(units))throw Error("Workload too large");
 return {imageEquivalentUnits:units,videoFrames:videos*averageVideoSeconds*KLINO_VIDEO_POLICY.framesPerSecond,liveEnabled:false as const};
}
