import AppShell from "@/components/layout/AppShell";
import KlinTV from "@/components/workspace/KlinTV";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function TVPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><KlinTV/></AppShell>;}
