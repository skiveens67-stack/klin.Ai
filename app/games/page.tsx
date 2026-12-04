import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import AvatarShop from "@/components/companion/AvatarShop";
export const dynamic="force-dynamic";
export default async function GamesPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><AvatarShop initialTab="play"/></AppShell>}
