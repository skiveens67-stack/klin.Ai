// Acknowledge UI reports without asserting unobserved events or confirming private routing.
export const UI_REPORT_ACK="Thanks for pointing that out. The interface may have displayed an external tool name even if my chat message did not. I should not dismiss what you saw. Klin uses external services where applicable; refer to its privacy information for processing disclosures. I cannot confirm the exact service used for an individual request from this conversation.";
export function reportsToolDisclosure(text:string){
 const s=text.toLowerCase().replace(/[’']/g,"").replace(/\breavel\b/g,"reveal").trim();
 if(s.length>800)return false;
 const subject=/\b(?:provider(?:s)?|external (?:tool|service)(?:s)?|implementation details)\b/.test(s);
 const report=/\b(?:reveal(?:ed|ing)?|show(?:ed|ing|n)?|display(?:ed|ing)?|expos(?:e|ed|ing)|leak(?:ed|ing)?|mention(?:ed|ing)?)\b/.test(s);
 const addressed=/\b(?:you|u|your|ur|klinie|klin|interface|screen)\b/.test(s);
 return subject&&report&&addressed&&!/^(?:how (?:to|do i|can i)|write|translate|summarize|explain how)\b/.test(s);
}
