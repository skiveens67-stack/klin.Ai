import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {createUserNotification} from "@/lib/notification-delivery";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {createCreatorGroup,publicCreatorGroup,requestCreatorMembership,reviewCreatorMembership,GROUP_CATEGORIES,type CreatorGroup,type GroupCategory,type Membership} from "@/lib/klin-creator-group-policy";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.KLIN_PHASE_INTEGRATION_ENABLED==="true"&&process.env.VERCEL_ENV==="preview";
const gid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const uid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function authenticate(){const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();return error?null:user;}
export async function GET(){try{const user=await authenticate();if(!user)return reply({error:"Sign in required."},401);if(!enabled())return reply({error:"Creator group storage is not enabled on this preview."},503);
 const db=createSupabaseAdminClient();const {data:memberships,error}=await db.from("klin_creator_members_v2").select("group_id,user_id,role,status").eq("user_id",user.id).limit(100);
 if(error)throw Error();const ids=(memberships??[]).map(m=>m.group_id);if(!ids.length)return reply({groups:[],memberships:[],requests:[],managedMembers:[]});
 const owned=(memberships??[]).filter(m=>m.role==="owner"&&m.status==="active").map(m=>m.group_id);
 const groups=await db.from("klin_creator_groups_v2").select("id,owner_id,name,category").in("id",ids);
 const requests=owned.length?await db.from("klin_creator_members_v2").select("group_id,user_id,role,status").in("group_id",owned).in("status",["pending","active"]).neq("role","owner").limit(200):{data:[],error:null};
 if(groups.error||requests.error)throw Error();return reply({groups:groups.data??[],memberships:memberships??[],requests:(requests.data??[]).filter(m=>m.status==="pending"),managedMembers:(requests.data??[]).filter(m=>m.status==="active")});
 }catch{return reply({error:"Creator group storage unavailable."},503);}}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const user=await authenticate();if(!user)return reply({error:"Sign in required."},401);if(!enabled())return reply({error:"Creator group storage is not enabled on this preview."},503);if(!user.email_confirmed_at)return reply({error:"Verify your email first."},403);
 const p=await readLimitedJson(request,4096);if(!p.ok)return reply({error:p.error},p.status);const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b))return reply({error:"Invalid request."},400);
 const db=createSupabaseAdminClient();
 if(b.action==="create"){
  if(typeof b.name!=="string"||b.name.trim().length<3||b.name.length>80||!GROUP_CATEGORIES.includes(b.category as GroupCategory)||typeof b.password!=="string"||b.password.length<8||Buffer.byteLength(b.password)>128)return reply({error:"Enter a group name, category and password of at least eight characters."},400);
  const {group}=createCreatorGroup({owner:user.id,name:b.name,category:b.category as GroupCategory,password:b.password});
  const {error}=await db.rpc("klin_create_group_v2",{p_id:group.id,p_owner:user.id,p_name:group.name,p_category:group.category,p_salt:group.salt,p_digest:group.passwordDigest});if(error)return reply({error:"Group creation unavailable or group limit reached."},409);return reply({group:publicCreatorGroup(group)},201);
 }
 if(!gid(b.groupId))return reply({error:"Invalid group ID."},400);
 if(b.action==="join"){
  if(typeof b.password!=="string"||b.password.length<8||Buffer.byteLength(b.password)>128)return reply({error:"Invalid password."},400);
  const rate=await db.rpc("klin_group_join_limit_v2",{p_user:user.id});if(rate.error)throw Error();if(rate.data!==true)return reply({error:"Too many attempts. Try again later."},429);
  const [g,m]=await Promise.all([db.from("klin_creator_groups_v2").select("id,owner_id,name,category,salt,password_digest").eq("id",b.groupId).maybeSingle(),db.from("klin_creator_members_v2").select("group_id,user_id,role,status").eq("group_id",b.groupId).eq("user_id",user.id).maybeSingle()]);
  if(g.error||m.error)throw Error();if(!g.data||m.data)return reply({error:"Group unavailable or join request already exists."},409);
  const group:CreatorGroup={id:g.data.id,owner:g.data.owner_id,name:g.data.name,category:g.data.category,salt:g.data.salt,passwordDigest:g.data.password_digest};
  const pending=requestCreatorMembership({group,authenticatedUser:user.id,password:b.password,rateLimitPassed:true,existing:null});if(!pending)return reply({error:"Group unavailable or password incorrect."},403);
  const {error}=await db.from("klin_creator_members_v2").insert({group_id:pending.groupId,user_id:pending.userId,role:pending.role,status:pending.status});if(error?.code==="23505")return reply({error:"Request already exists."},409);if(error)throw Error();
  let notificationDelivered=false;try{const n=await createUserNotification({userId:group.owner,category:"product",title:"Creator Group join request",body:"A member has requested access to your Creator Group. Review the request in Creator Group.",actionUrl:"/creator-groups"});notificationDelivered=!!n.notificationId;}catch{/* The persistent pending request remains available even if notification delivery fails. */}
  return reply({membership:pending,notificationDelivered},201);
 }
 if(b.action==="manage"){
  if(!uid(b.userId)||b.userId===user.id||!["editor","viewer","remove"].includes(String(b.role))||Object.keys(b).some(k=>!["action","groupId","userId","role"].includes(k)))return reply({error:"Invalid member action."},400);
  const {data:g,error:read}=await db.from("klin_creator_groups_v2").select("id").eq("id",b.groupId).eq("owner_id",user.id).maybeSingle();
  if(read)throw Error();if(!g)return reply({error:"Group not found or you are not the owner."},404);
  const {data,error}=await db.from("klin_creator_members_v2").update(b.role==="remove"?{role:"viewer",status:"denied"}:{role:b.role}).eq("group_id",b.groupId).eq("user_id",b.userId).eq("status","active").neq("role","owner").select("group_id,user_id,role,status").maybeSingle();
  if(error)throw Error();if(!data)return reply({error:"Active member not found."},409);return reply({membership:data});
 }
 if(b.action==="review"){
  if(!uid(b.userId)||(b.decision!=="approve"&&b.decision!=="deny")||(b.role!=="editor"&&b.role!=="viewer"))return reply({error:"Invalid review."},400);
  const [g,m]=await Promise.all([db.from("klin_creator_groups_v2").select("id,owner_id,name,category,salt,password_digest").eq("id",b.groupId).eq("owner_id",user.id).maybeSingle(),db.from("klin_creator_members_v2").select("group_id,user_id,role,status").eq("group_id",b.groupId).eq("user_id",b.userId).eq("status","pending").maybeSingle()]);
  if(g.error||m.error)throw Error();if(!g.data||!m.data)return reply({error:"Pending request not found or you are not the owner."},404);
  const group:CreatorGroup={id:g.data.id,owner:g.data.owner_id,name:g.data.name,category:g.data.category,salt:g.data.salt,passwordDigest:g.data.password_digest};
  const membership:Membership={groupId:m.data.group_id,userId:m.data.user_id,role:m.data.role,status:m.data.status};
  const reviewed=reviewCreatorMembership({group,authenticatedOwner:user.id,membership,decision:b.decision,role:b.role});
  const {data,error}=await db.from("klin_creator_members_v2").update({role:reviewed.role,status:reviewed.status}).eq("group_id",reviewed.groupId).eq("user_id",reviewed.userId).eq("status","pending").select("group_id,user_id,role,status").maybeSingle();
  if(error)throw Error();if(!data)return reply({error:"Request already reviewed."},409);return reply({membership:reviewed});
 }
 return reply({error:"Unsupported action."},400);
 }catch{return reply({error:"Creator group operation unavailable."},503);}
}
