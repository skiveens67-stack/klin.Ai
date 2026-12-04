import {acceptedPreviewTerms} from "@/lib/klin-preview-acceptance";
import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin"},403);try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user?.email_confirmed_at)return reply({error:"Sign in and verify email first"},403);
 if(!await acceptedPreviewTerms(user.id))return reply({error:"Accept the current Klin preview terms first."},403);const parsed=await readLimitedJson(request,1024);if(!parsed.ok)return reply({error:parsed.error},parsed.status);const b=parsed.value as Record<string,unknown>|null;if(!b||typeof b.room!=="string"||!/^[A-Z0-9]{6}$/.test(b.room)||!Number.isInteger(b.x)||!Number.isInteger(b.y)||!["idle","walk","run","jump","wave","dance","sit"].includes(String(b.motion)))return reply({error:"Invalid room or movement"},400);const {data,error}=await createSupabaseAdminClient().rpc("klin_avatar_room_tick",{p_user:user.id,p_room:b.room,p_x:b.x,p_y:b.y,p_motion:b.motion,p_leave:b.leave===true});if(error)return reply({error:error.message==="Room full"?"Room full":"Unable to join room"},409);return reply(data)}catch{return reply({error:"Room service unavailable"},503)}}
