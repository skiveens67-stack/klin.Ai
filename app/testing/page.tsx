import Link from "next/link";
import {qaOwner} from "@/lib/klin-qa-owner";
import {isAnimationGalleryOwner} from "@/lib/klin-animation-access";
import AppShell from "@/components/layout/AppShell";
import KlinTesting from "@/components/testing/KlinTesting";
import LocalQARoster from "@/components/testing/LocalQARoster";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function TestingPage() {
  const user = await requireAuthenticatedUser();
  const showGallery=isAnimationGalleryOwner(user);
  return <AppShell userEmail={user.email ?? ""}>{await qaOwner()&&<Link href="/admin/qa">Private QA control room</Link>}{showGallery&&<p><Link href="/testing/animations">Klinie animation testing</Link></p>}<LocalQARoster /><KlinTesting /></AppShell>;
}
