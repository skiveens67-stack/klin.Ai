import {imageProviderProposal} from "./image-provider-team.mjs";
// Synthetic QA policy. These are desired model profiles, not claims of live providers.
export const QA_BRAIN_LABEL="Klin V6 Ultra Smart";
export const QA_TOOLS=Object.freeze({
 openai:{purpose:"reasoning, debugging, visual review, code generation",integration:"OpenAI API / existing Klin brain adapter",liveVerified:false},
 gemini:{purpose:"image and video generation",integration:"existing Klin creative route",liveVerified:false},
 canva:{purpose:"editable designs, graphics, presentation and video exports",integration:"Canva OAuth / Connect API",liveVerified:false},
 unity:{purpose:"game projects, Unity builds and test results",integration:"Unity project / Editor or Build Automation",liveVerified:false},
 github:{purpose:"source review, isolated test branches and CI",integration:"GitHub",liveVerified:false},
 vercel:{purpose:"web and app preview builds",integration:"Vercel",liveVerified:false},
 deepgram:{purpose:"voice transcription and speech",integration:"existing Klin voice routes",liveVerified:false},
 playwright:{purpose:"browser tests and video capture",integration:"local Playwright runner",liveVerified:false},
 stripe:{purpose:"sandbox-only payment scenarios",integration:"isolated mocked payment flows",liveVerified:false}
});
const profiles={
 general:{modelProfile:"general",effort:"high",tools:["playwright","openai"]},
 engineering:{modelProfile:"coding",effort:"high",tools:["playwright","openai","github","vercel"]},
 security:{modelProfile:"complex",effort:"high",tools:["playwright","openai","github"]},
 visual:{modelProfile:"analysis",effort:"high",tools:["playwright","openai","gemini","canva"]},
 video:{modelProfile:"complex",effort:"high",tools:["playwright","openai","gemini","canva"]},
 game:{modelProfile:"coding",effort:"high",tools:["playwright","openai","unity","github"]},
 voice:{modelProfile:"analysis",effort:"high",tools:["playwright","openai","deepgram"]},
 payment:{modelProfile:"complex",effort:"high",tools:["playwright","openai","stripe"]},
};
export const QA_PROVIDER_ROTATION=Object.freeze(["openai","gemini","unity","canva","github","vercel","deepgram","stripe","playwright"]);
export function rotatingProvider(testerId,cycle){
 const index=Number(/^qa-(\d{2})$/.exec(testerId)?.[1])-1;
 if(!Number.isInteger(index)||index<0||index>=59||!Number.isSafeInteger(cycle)||cycle<0)throw Error("Invalid tester or cycle");
 return QA_PROVIDER_ROTATION[(index+cycle%QA_PROVIDER_ROTATION.length)%QA_PROVIDER_ROTATION.length];
}
export function qaRoute(role,cycle=0){
 const feature=role.feature.toLowerCase();
 const job=/payment|checkout|escrow|gems|wallet|pricing|rewards|marketplace/.test(feature)?"payment":
 /signup|sign in|verification|password|passkey|session|security|privacy|terms/.test(feature)?"security":
 /video|klin tv/.test(feature)?"video":
 /playground|game/.test(feature)?"game":
 /voice|read aloud|sounds/.test(feature)?"voice":
 /image|drawing|animation|avatar|emoji|dog|robot|ads studio/.test(feature)?"visual":
 /builder|workspace|attachments|keyboard|scrolling|performance|navigation|accessibility|retry/.test(feature)?"engineering":"general";
 const p=profiles[job];
 return {imageProviderSpecialist:imageProviderProposal(role.id),brainLabel:QA_BRAIN_LABEL,job,rotationProvider:role.id?rotatingProvider(role.id,cycle):null,rotationScope:"separate provider contract scenario; live execution not verified",modelProfile:p.modelProfile,reasoningEffort:p.effort,plannedTools:[...p.tools],executionMode:"local-smoke-only",aiAgentActive:false,actualEngine:"playwright",providerCallsEnabled:false};
}
