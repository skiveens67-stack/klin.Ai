import AppShell from "@/components/layout/AppShell";
import KlinCreatorGroups from "@/components/workspace/KlinCreatorGroups";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function CreatorGroupsPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><KlinCreatorGroups/></AppShell>}
