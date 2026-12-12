import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {notFound} from "next/navigation";
import Link from "next/link";
import MangaOriginalCatalog from "@/components/workspace/MangaOriginalCatalog";
export const dynamic="force-dynamic";
export default async function MangaCatalog(){
 if(process.env.VERCEL_ENV==="production"||process.env.KLIN_LIFE_PREVIEW_ENABLED!=="true")notFound();
 const user=await requireAuthenticatedUser("/manga");
 return <AppShell userEmail={user.email??""}><main className="klin-guide-page"><header className="klin-tv-hero"><div><small>KLIN ORIGINALS</small><h1>Klin Mangas and Anime’s</h1><p>Original manga and animated series.</p></div></header><section className="klin-guide-panel"><h2>Manga</h2><h3>青の悪魔 · Blue Demon</h3><p>15+ advisory · Supernatural action · Japanese original / US English · Five chapters per weekly batch after approval.</p><p>Opening arc: 5 chapters, 100 planned pages. Artwork production and review pending.</p><Link className="klin-guide-primary" href="/manga/blue-demon">Open Blue Demon</Link></section><MangaOriginalCatalog/><section className="klin-guide-panel"><h2>Anime</h2><p>Original animated series will appear here when approved. No anime adaptation is available yet.</p><Link className="klin-guide-secondary" href="/tv">Klin TV</Link></section></main></AppShell>;
}
