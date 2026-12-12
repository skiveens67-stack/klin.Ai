import "server-only";

import { redirect } from "next/navigation";
import {safeLoginReturn} from "@/lib/auth-return";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function requireAuthenticatedUser(returnTo?:string) {
  let user: User | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const result = await supabase.auth.getUser();
    if (!result.error) user = result.data.user;
  } catch {
    redirect("/login?error=configuration");
  }
  if (!user) { const target=safeLoginReturn(returnTo); redirect(target?"/login?next="+encodeURIComponent(target):"/login"); }
  return user;
}
