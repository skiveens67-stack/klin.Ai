import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {PREVIEW_TERMS_VERSION} from "@/lib/klin-preview-terms";
import {acceptedPreviewTerms} from "@/lib/klin-preview-acceptance";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export const dynamic="force-dynamic";
export async function GET(){try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required"},401);return reply({accepted:await acceptedPreviewTerms(user.id),version:PREVIEW_TERMS_VERSION})}catch{return reply({error:"Unable to check terms"},503)}}
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin"},403);try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required"},401);const parsed=await readLimitedJson(request,1024);if(!parsed.ok)return reply({error:parsed.error},parsed.status);const body=parsed.value as {version?:string;agree?:boolean;privacy?:boolean}|null;if(!body||body.version!==PREVIEW_TERMS_VERSION||body.agree!==true||body.privacy!==true)return reply({error:"Review the current terms and privacy notice"},400);const {error}=await createSupabaseAdminClient().from("klin_preview_acceptances").upsert({user_id:user.id,version:PREVIEW_TERMS_VERSION},{onConflict:"user_id,version",ignoreDuplicates:true});if(error)throw Error();return reply({accepted:true,version:PREVIEW_TERMS_VERSION})}catch{return reply({error:"Unable to save acceptance"},503)}}
