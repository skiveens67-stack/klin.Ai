// Account-specific preview; server authorization and RLS precede retrieval.
import "server-only";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {retrieveSavedMemories} from "@/lib/klin-saved-memory";
import {brainMemoryPreviewEnabled} from "@/lib/klin-lab-memory";
export async function loadOwnBrainMemories(prompt:string,expectedUserId:string){
 if(!brainMemoryPreviewEnabled())return {state:"disabled" as const};
 const db=await createSupabaseServerClient();
 const {data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user||user.id!==expectedUserId||!user.email_confirmed_at)return {state:"unauthorized" as const};
 const rows=[];
 for(let offset=0;offset<3000;offset+=500){
  const {data,error}=await db.from("klin_brain_memories").select("slot,question,answer").eq("user_id",user.id).order("slot").range(offset,offset+499);
  if(error)return {state:"unavailable" as const};
  rows.push(...(data??[]));
  if((data?.length??0)<500)break;
 }
 return {state:"ready" as const,evidence:retrieveSavedMemories(prompt,rows)};
}
