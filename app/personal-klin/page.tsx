import AppShell from "@/components/layout/AppShell";
import PersonalKlinDrafts from "@/components/workspace/PersonalKlinDrafts";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function PersonalKlinPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><PersonalKlinDrafts/></AppShell>}
