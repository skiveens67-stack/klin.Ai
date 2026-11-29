import "server-only";
import {cookies} from "next/headers";
import {createHash} from "node:crypto";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
export async function refreshPlanGems(user:{id:string;email_confirmed_at?:string|null}){
 if(!user.email_confirmed_at)return {error:null};
 const jar=await cookies();const token=jar.get("klin_bonus_device")?.value;
 if(!token||!/^[a-f0-9]{64}$/.test(token))return {error:null};
 return createSupabaseAdminClient().rpc("klin_claim_plan_welcome",{p_user:user.id,p_device:createHash("sha256").update(token).digest("hex")});
}
