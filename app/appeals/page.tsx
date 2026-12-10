import AppShell from "@/components/layout/AppShell";
import KlinAppeals from "@/components/workspace/KlinAppeals";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function AppealsPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><main className="klin-guide-page"><h1>Appeals</h1><KlinAppeals/></main></AppShell>}
