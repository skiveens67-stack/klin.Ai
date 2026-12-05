import {notFound} from "next/navigation";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import WorkerMailbox from "@/components/testing/WorkerMailbox";
export const dynamic="force-dynamic";
export default async function Page(){const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user||!user.email_confirmed_at||user.app_metadata?.synthetic_qa!==true)notFound();const db=createSupabaseAdminClient();const {data,error:lookup}=await db.from("klin_qa_mailboxes").select("worker_id").eq("auth_user_id",user.id).maybeSingle();if(lookup||!data)notFound();return <WorkerMailbox/>;}
