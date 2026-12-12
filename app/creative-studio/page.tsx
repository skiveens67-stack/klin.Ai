import Link from "next/link";
import AppShell from "@/components/layout/AppShell";
import MediaLibrary from "@/components/workspace/MediaLibrary";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function CreativeStudioPage() {
  const user = await requireAuthenticatedUser();
  return <AppShell userEmail={user.email ?? ""}><p style={{padding:"0 16px"}}><Link href="/music-video">Open music video studio</Link></p><MediaLibrary /></AppShell>;
}
