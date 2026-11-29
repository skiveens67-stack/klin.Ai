import AppShell from "@/components/layout/AppShell";
import DeveloperKeys from "@/components/workspace/DeveloperKeys";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function DeveloperPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><DeveloperKeys/></AppShell>}
