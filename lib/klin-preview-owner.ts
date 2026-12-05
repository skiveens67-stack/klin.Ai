import "server-only";
// Retired personal-account QA exemptions. All users now follow ordinary plan, chat and media rules.
// Code-only QA workers never authenticate through this helper. Existing wallet balances are untouched.
export function isPreviewOwner(_user:{id:string;email?:string|null;email_confirmed_at?:string|null}){
 return false;
}
