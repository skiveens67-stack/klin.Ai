import AppShell from "@/components/layout/AppShell";
import WorkforceWorkspace from "@/components/workforce/WorkforceWorkspace";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function WorkforcePage({searchParams}:{searchParams:Promise<{tab?:string}>}) {
  const user = await requireAuthenticatedUser();
  const {tab}=await searchParams;
  return <AppShell userEmail={user.email ?? ""}><WorkforceWorkspace initialTab={tab==="hire"?"hire":"find"} /></AppShell>;
}