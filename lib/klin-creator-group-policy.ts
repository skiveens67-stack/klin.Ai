import {randomBytes,scryptSync,timingSafeEqual} from "node:crypto";
export const GROUP_CATEGORIES=["website","app","game"] as const;
export type GroupCategory=typeof GROUP_CATEGORIES[number];
export type GroupRole="owner"|"editor"|"viewer";
export type CreatorGroup={id:string;owner:string;name:string;category:GroupCategory;salt:string;passwordDigest:string};
export type Membership={groupId:string;userId:string;role:GroupRole;status:"pending"|"active"|"denied"};
const idOk=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const passwordOk=(v:unknown):v is string=>typeof v==="string"&&v.length>=8&&Buffer.byteLength(v)<=128;
function hashPassword(password:string,salt:string){return scryptSync(password,Buffer.from(salt,"hex"),32).toString("hex");}
export function createCreatorGroup(input:{owner:string;name:string;category:GroupCategory;password:string}){
 if(!idOk(input.owner)||typeof input.name!=="string"||input.name.trim().length<3||input.name.length>80||!GROUP_CATEGORIES.includes(input.category)||!passwordOk(input.password))throw Error("Invalid creator group");
 const salt=randomBytes(16).toString("hex");
 const group:CreatorGroup={id:randomBytes(16).toString("hex"),owner:input.owner,name:input.name.trim(),category:input.category,salt,passwordDigest:hashPassword(input.password,salt)};
 const membership:Membership={groupId:group.id,userId:input.owner,role:"owner",status:"active"};
 return {group,membership};
}
export function publicCreatorGroup(group:CreatorGroup){return {id:group.id,owner:group.owner,name:group.name,category:group.category};}
// A shared, server-enforced attempt limit must be checked before expensive password verification.
export function requestCreatorMembership(input:{group:CreatorGroup;authenticatedUser:string;password:string;rateLimitPassed:boolean;existing:Membership|null}):Membership|null{
 const g=input.group;
 if(!g||!idOk(input.authenticatedUser)||input.authenticatedUser===g.owner||input.rateLimitPassed!==true||input.existing!==null||!passwordOk(input.password)||!(/^[a-f0-9]{32}$/.test(g.salt))||!(/^[a-f0-9]{64}$/.test(g.passwordDigest)))return null;
 if(!timingSafeEqual(Buffer.from(hashPassword(input.password,g.salt),"hex"),Buffer.from(g.passwordDigest,"hex")))return null;
 return {groupId:g.id,userId:input.authenticatedUser,role:"viewer",status:"pending"};
}
export function reviewCreatorMembership(input:{group:CreatorGroup;authenticatedOwner:string;membership:Membership;decision:"approve"|"deny";role:"editor"|"viewer"}):Membership{
 const {group:g,membership:m}=input;
 if(!g||!m||g.owner!==input.authenticatedOwner||m.groupId!==g.id||m.userId===g.owner||m.status!=="pending"||m.role==="owner"||!["approve","deny"].includes(input.decision)||!["editor","viewer"].includes(input.role))throw Error("Not authorized to review membership");
 return {...m,role:input.decision==="approve"?input.role:"viewer",status:input.decision==="approve"?"active":"denied"};
}
export function mayUseCreatorProject(groupId:string,userId:string,membership:Membership|null,action:"read"|"edit"|"manage"){
 if(!membership||membership.groupId!==groupId||membership.userId!==userId||membership.status!=="active"||!["owner","editor","viewer"].includes(membership.role))return false;
 return action==="read"||action==="edit"&&membership.role!=="viewer"||action==="manage"&&membership.role==="owner";
}
export function mayRevealFamilyContact(input:{viewerIsOwner:boolean;contactSharedWithViewer:boolean;activeMembership:boolean;guardianRestrictionsPassed:boolean;blocked:boolean}){
 return input.blocked===false&&input.guardianRestrictionsPassed===true&&(input.viewerIsOwner===true||input.activeMembership===true&&input.contactSharedWithViewer===true);
}
// No group join, password store, notification, chat, or family permission change occurs until an authenticated transactional adapter persists the decision.
