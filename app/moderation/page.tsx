import AppShell from "@/components/layout/AppShell";
import ModeratorWorkspace from "@/components/settings/ModeratorWorkspace";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export default async function ModerationPage(){const user=await requireAuthenticatedUser();if(!(process.env.KLIN_MODERATOR_USER_IDS??"").split(",").map(x=>x.trim()).includes(user.id))redirect("/");return <AppShell userEmail={user.email??""}><ModeratorWorkspace/></AppShell>}
