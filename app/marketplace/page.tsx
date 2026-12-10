import KlinGivingQuotes from "@/components/workspace/KlinGivingQuotes";
import AppShell from "@/components/layout/AppShell";
import SellerWorkspace from "@/components/workspace/SellerWorkspace";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function MarketplacePage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><SellerWorkspace/><main className="klin-guide-page"><KlinGivingQuotes mode="exchange"/></main></AppShell>;}
