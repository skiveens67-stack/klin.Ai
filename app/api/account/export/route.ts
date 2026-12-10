import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {buildScopedAccountExport} from "@/lib/klin-privacy-recovery";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{
  const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user?.email||!user.email_confirmed_at)return reply({error:"Verified account required."},401);
  const p=await readLimitedJson(request,2048);if(!p.ok)return reply({error:p.error},p.status);
  const b=p.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>k!=="password")||typeof b.password!=="string"||!b.password.length||b.password.length>128)return reply({error:"Enter your current password."},400);
  const {data:assurance,error:assuranceError}=await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assuranceError||!assurance||assurance.nextLevel==="aal2"&&assurance.currentLevel!=="aal2")return reply({error:"Complete account authentication before exporting."},403);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return reply({error:"Export unavailable."},503);
  const verifier=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:proof,error:proofError}=await verifier.auth.signInWithPassword({email:user.email,password:b.password});
  if(proofError||proof.user?.id!==user.id){if(proof.session)await verifier.auth.signOut({scope:"local"});return reply({error:"Password verification failed."},401);}
  const logout=await verifier.auth.signOut({scope:"local"});if(logout.error)return reply({error:"Could not complete reauthentication."},503);
  // Use the original authenticated RLS client, never admin privileges, for every row.
  const [profile,accountProfile,chats,projects]=await Promise.all([
   auth.from("klin_profiles").select("user_id,username,account_number,created_at").eq("user_id",user.id).maybeSingle(),
   auth.from("profiles").select("id,full_name,username,display_name,bio,created_at").eq("id",user.id).maybeSingle(),
   auth.from("messages").select("id,user_id,role,content,created_at").eq("user_id",user.id).in("role",["user","assistant"]).order("created_at",{ascending:true}).limit(501),
   auth.from("creator_projects").select("id,owner_user_id,title,description,created_at").eq("owner_user_id",user.id).order("created_at",{ascending:true}).limit(201)
  ]);
  if(profile.error||accountProfile.error||chats.error||projects.error)return reply({error:"Unable to load export records."},503);
  if((chats.data?.length??0)>500||(projects.data?.length??0)>200)return reply({error:"Export exceeds preview limits. Contact support for a complete export."},413);
  const rows:Parameters<typeof buildScopedAccountExport>[1][number][]=[];
  if(accountProfile.data)rows.push({owner:accountProfile.data.id,id:accountProfile.data.id,kind:"profile",title:"Klin profile",body:JSON.stringify({fullName:accountProfile.data.full_name,username:accountProfile.data.username,displayName:accountProfile.data.display_name,bio:accountProfile.data.bio,accountNumber:profile.data?.account_number??null}),createdAt:Date.parse(accountProfile.data.created_at)});
  else if(profile.data)rows.push({owner:profile.data.user_id,id:profile.data.user_id,kind:"profile",title:"Klin profile",body:JSON.stringify({username:profile.data.username,accountNumber:profile.data.account_number}),createdAt:Date.parse(profile.data.created_at)});
  for(const m of chats.data??[])rows.push({owner:m.user_id,id:m.id,kind:"chat",title:m.role,body:m.content,createdAt:Date.parse(m.created_at)});
  for(const m of projects.data??[])rows.push({owner:m.owner_user_id,id:m.id,kind:"project",title:m.title,body:m.description??"",createdAt:Date.parse(m.created_at)});
  const result=buildScopedAccountExport(user.id,rows,true);
  return new Response(JSON.stringify({...result,scope:"Profile, text messages and project descriptions only; excludes attachments, billing and stored credential fields. Text you wrote may contain sensitive information. Keep this file private."},null,2),{headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":"attachment; filename=klin-account-text-export.json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return reply({error:"Account export unavailable or exceeds preview limits."},503);}
}
