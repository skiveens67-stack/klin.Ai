import Link from "next/link";
import AppShell from "@/components/layout/AppShell";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export default async function ShopPage() {
  const user = await requireAuthenticatedUser();
  const db = await createSupabaseServerClient();
  const { data: listings, error } = await db.from("marketplace_listings")
    .select("id,project_id,listing_type,price_minor,currency,starts_at,ends_at")
    .eq("status","active").lte("starts_at",new Date().toISOString()).or("ends_at.is.null,ends_at.gt."+new Date().toISOString()).order("created_at",{ascending:false}).limit(100);
  const ids = (listings ?? []).map(item=>item.project_id);
  const projectsResult = ids.length ? await db.from("creator_projects").select("id,title,description,project_type").eq("status","published").eq("visibility","public").in("id",ids) : {data:[],error:null};
  const products = new Map((projectsResult.data ?? []).map(project=>[project.id,project]));
  const items = (listings ?? []).filter(item=>products.has(item.project_id));
  return <AppShell userEmail={user.email ?? ""}><main className="klin-guide-page">
    <header className="klin-guide-hero"><div><small>KLIN MARKETPLACE</small><h1>Shop</h1><p>Discover websites, apps, games and digital creations from the community.</p></div><Link className="klin-guide-secondary" href="/marketplace">Sell a product</Link></header>
    <section className="klin-guide-panel"><div><strong>Shop safely</strong><p>Only active, approved listings with published public projects appear here. Purchasing is not yet enabled in this preview.</p></div></section>
    {error || projectsResult.error ? <p role="alert" className="klin-testing-error">Unable to load the shop. Try refreshing.</p> : items.length === 0 ? <div className="klin-guide-empty"><strong>No approved products yet</strong><p>New products will appear after sellers submit them and they are approved.</p><Link href="/marketplace">Create a seller listing</Link></div> : <div className="klin-shop-grid">{items.map(item=>{const product=products.get(item.project_id)!; let price="Auction"; if(item.price_minor != null && item.listing_type==="fixed_price"){try{price=new Intl.NumberFormat("en-US",{style:"currency",currency:item.currency || "USD"}).format(Number(item.price_minor)/100);}catch{price="Price unavailable";}} return <article className="klin-shop-card" key={item.id}><small>{product.project_type.toUpperCase()}</small><h2>{product.title}</h2><p>{product.description || "Creator product"}</p><strong>{price}</strong><button disabled className="module-submit">Checkout unavailable</button></article>;})}</div>}
  </main></AppShell>;
}
