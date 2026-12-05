import "server-only";
import {createSupabaseServerClient} from "@/lib/supabase/server";
export async function qaOwner(requireMfa=false){
 const id=process.env.KLIN_QA_OWNER_USER_ID?.trim();
 if(!id||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null;
 const auth=await createSupabaseServerClient();
 const {data:{user},error}=await auth.auth.getUser();
 if(error||!user||user.id!==id||!user.email_confirmed_at)return null;
 if(requireMfa){const {data,error:mfaError}=await auth.auth.mfa.getAuthenticatorAssuranceLevel();if(mfaError||data?.currentLevel!=="aal2")return null;}
 return user;
}
