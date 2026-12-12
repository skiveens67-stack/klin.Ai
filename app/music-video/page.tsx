import AppShell from "@/components/layout/AppShell";
import MusicVideoStudio from "@/components/chat/MusicVideoStudio";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function MusicVideoPage() {
  const user = await requireAuthenticatedUser();
  return <AppShell userEmail={user.email ?? ""}><MusicVideoStudio key={user.id}/></AppShell>;
}
