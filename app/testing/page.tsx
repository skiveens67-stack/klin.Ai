import Link from "next/link";
import {qaOwner} from "@/lib/klin-qa-owner";
import AppShell from "@/components/layout/AppShell";
import KlinTesting from "@/components/testing/KlinTesting";
import LocalQARoster from "@/components/testing/LocalQARoster";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function TestingPage() {
  const user = await requireAuthenticatedUser();
  return <AppShell userEmail={user.email ?? ""}>{await qaOwner()&&<><Link href="/admin/qa">Private QA control room</Link> {process.env.VERCEL_ENV==="preview"&&process.env.KLIN_LAB_SECRET&&<Link href="/testing/brain">Independent brain</Link>}</>}<LocalQARoster /><KlinTesting /></AppShell>;
}
