import "server-only";
import {createHash} from "node:crypto";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {PREVIEW_TERMS_VERSION,PREVIEW_TERMS,ELECTRONIC_SIGN_CONSENT} from "@/lib/klin-preview-terms";
export const AGREEMENT_TEXT=["Klin Preview Agreement",PREVIEW_TERMS_VERSION,...PREVIEW_TERMS.map(([title,body])=>title+"\n"+body),ELECTRONIC_SIGN_CONSENT].join("\n\n");
export const AGREEMENT_HASH=createHash("sha256").update(AGREEMENT_TEXT).digest("hex");
export async function signedPreviewRecord(userId:string){
 const {data,error}=await createSupabaseAdminClient().from("klin_preview_acceptances").select("version,accepted_at,signed_name,agreement_text,agreement_sha256,electronic_consent,privacy_acknowledged,eligibility_confirmed").eq("user_id",userId).eq("version",PREVIEW_TERMS_VERSION).maybeSingle();
 if(error)throw Error("Unable to check terms");
 if(!data?.signed_name||!data.electronic_consent||!data.privacy_acknowledged||!data.eligibility_confirmed||data.agreement_sha256!==AGREEMENT_HASH||data.agreement_text!==AGREEMENT_TEXT)return null;
 return data;
}
export async function acceptedPreviewTerms(userId:string){return Boolean(await signedPreviewRecord(userId))}
