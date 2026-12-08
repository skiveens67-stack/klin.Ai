// Account-specific preview; server authorization and RLS precede retrieval.
import "server-only";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {retrieveSavedMemories} from "@/lib/klin-saved-memory";
export async function loadOwnBrainMemories(prompt:string){
 if(process.env.VERCEL_ENV!=="preview"||process.env.KLIN_BRAIN_MEMORY_PREVIEW_ENABLED!=="true")return {state:"disabled" as const};
 const db=await createSupabaseServerClient();
 const {data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user||!user.email_confirmed_at)return {state:"unauthorized" as const};
 const {data,error}=await db.from("klin_brain_memories").select("slot,question,answer").eq("user_id",user.id).order("slot").limit(100);
 if(error)return {state:"unavailable" as const};
 return {state:"ready" as const,evidence:retrieveSavedMemories(prompt,data??[])};
}
// No external-model forwarding or automatic global training. Use only with an
// explicitly authorized local model after the preview privacy checks pass.
