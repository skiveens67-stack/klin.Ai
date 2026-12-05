// Permanent specialist assignments alongside rotating browser smoke duties.
// Discovery is proposal-only; do not acquire credentials or connect services autonomously.
export const IMAGE_PROVIDER_TEAM=Object.freeze({
 "qa-23":{duty:"research",instruction:"Find legitimate image-generation APIs with official current docs, recurring free quotas, regional availability, authentication, permitted commercial use, model licenses, data retention, moderation and overage behavior. Distinguish one-time credits from free recurring usage. Submit candidate evidence for GPT review."},
 "qa-24":{duty:"integration-proposal",instruction:"Prepare isolated adapter and mocked contract-test proposals for independently approved candidates only. No arbitrary outbound URLs, credentials, paid usage, account creation or production changes. Require GPT approval before connection and before live synthetic tests."},
 "qa-25":{duty:"quality-and-fallback",instruction:"Design synthetic test cases for image quality, quota exhaustion, errors, safety, duplicate requests and fallback to Klin's own graphics engine. Verify results independently and submit evidence and recommendations to GPT."}
});
for(const assignment of Object.values(IMAGE_PROVIDER_TEAM))Object.freeze(assignment);
export function imageProviderAssignment(id){return typeof id==="string"&&Object.hasOwn(IMAGE_PROVIDER_TEAM,id)?IMAGE_PROVIDER_TEAM[id]:null}
export const IMAGE_PROVIDER_CANDIDATES=Object.freeze([
 {id:"cloudflare",docs:"https://developers.cloudflare.com/workers-ai/platform/pricing/",portal:"https://dash.cloudflare.com/",freeType:"recurring",status:"research-required"},
 {id:"zhipu",docs:"https://docs.bigmodel.cn/cn/guide/models/free/cogview-3-flash",portal:"https://open.bigmodel.cn/",freeType:"reported-free-model",status:"research-required"},
 {id:"modelscope",docs:"https://modelscope.cn/docs",portal:"https://modelscope.cn/",freeType:"reported-daily-shared-quota",status:"research-required"},
 {id:"pollinations",docs:"https://github.com/pollinations/pollinations",portal:"https://enter.pollinations.ai/",freeType:"conditional-credits",status:"research-required"},
 {id:"stability",docs:"https://platform.stability.ai/pricing",portal:"https://platform.stability.ai/",freeType:"introductory-only",status:"research-required"}
]);
for(const candidate of IMAGE_PROVIDER_CANDIDATES)Object.freeze(candidate);
export function imageProviderProposal(id){
 const assignment=imageProviderAssignment(id);
 return assignment?{...assignment,status:"awaiting-research-and-GPT-review",approvalRequired:true,providerCallsEnabled:false,connectionAllowed:false,candidates:IMAGE_PROVIDER_CANDIDATES.map(x=>x.id)}:null;
}
