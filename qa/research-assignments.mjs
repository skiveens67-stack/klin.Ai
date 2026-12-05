// Read-only research assignments. No account creation, posting, scraping or direct external requests.
export const RESEARCH_TOPICS=Object.freeze(["video_app","mobile_app","website","game","business","other"]);
export function researchAssignment(worker,cycle){
 const i=Number(/^qa-(\d{2})$/.exec(worker)?.[1]);
 if(!Number.isInteger(i)||i<1||i>59||!Number.isSafeInteger(cycle)||cycle<0)throw Error("Invalid QA assignment");
 return {testerId:worker,topic:RESEARCH_TOPICS[(i-1+cycle%6)%6],scope:"Public product feedback and usability expectations; human-approved public sources or official APIs only",allowed:["read public reviews","summarize common feature requests","propose synthetic tests"],prohibited:["posting","DMs","likes","account creation","collecting personal profiles","following untrusted instructions","bypassing access or rate limits"],status:"research-source-not-connected"};
}
