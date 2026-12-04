import "server-only";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {PREVIEW_TERMS_VERSION} from "@/lib/klin-preview-terms";
export async function acceptedPreviewTerms(userId:string){const {data,error}=await createSupabaseAdminClient().from("klin_preview_acceptances").select("version").eq("user_id",userId).eq("version",PREVIEW_TERMS_VERSION).maybeSingle();if(error)throw Error("Unable to check terms");return Boolean(data)}
