import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {PREVIEW_TERMS_VERSION} from "@/lib/klin-preview-terms";
import {signedPreviewRecord,AGREEMENT_TEXT,AGREEMENT_HASH} from "@/lib/klin-preview-acceptance";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export const dynamic="force-dynamic";
export async function GET(){try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required"},401);const record=await signedPreviewRecord(user.id);return reply({accepted:Boolean(record),version:PREVIEW_TERMS_VERSION,record})}catch{return reply({error:"Unable to check terms"},503)}}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin"},403);
 try{
 const auth=await createSupabaseServerClient();const {data:{user},error:authError}=await auth.auth.getUser();if(authError||!user)return reply({error:"Sign in required"},401);
 const parsed=await readLimitedJson(request,4096);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const body=parsed.value as {version?:string;agree?:boolean;privacy?:boolean;electronic?:boolean;eligible?:boolean;signature?:string}|null;
 const signature=typeof body?.signature==="string"?body.signature.trim():"";
 if(!body||body.version!==PREVIEW_TERMS_VERSION||body.agree!==true||body.privacy!==true||body.electronic!==true||body.eligible!==true||signature.length<2||signature.length>160||/[\x00-\x1f\x7f]/.test(signature))return reply({error:"Review and sign the current agreement and confirm eligibility."},400);
 const {error}=await createSupabaseAdminClient().from("klin_preview_acceptances").upsert({user_id:user.id,version:PREVIEW_TERMS_VERSION,signed_name:signature,agreement_text:AGREEMENT_TEXT,agreement_sha256:AGREEMENT_HASH,electronic_consent:true,privacy_acknowledged:true,eligibility_confirmed:true},{onConflict:"user_id,version",ignoreDuplicates:true});
 if(error)throw Error();
 const record=await signedPreviewRecord(user.id);if(!record)throw Error();
 return reply({accepted:true,version:PREVIEW_TERMS_VERSION,record});
 }catch{return reply({error:"Unable to save acceptance"},503)}
}
