import AppShell from "@/components/layout/AppShell";
import BugRewards from "@/components/workspace/BugRewards";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function BugReportsPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><BugRewards/></AppShell>}
