import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import AppShell from "@/components/layout/AppShell";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const species = ["Dog","Cat","Rabbit","Guinea pig","Hamster","Bird","Fish","Other domestic pet"];
const ages = ["Baby","Young","Adult","Senior","Unknown"];
const types = ["Adoption","Rehoming","Sale"];
const columns = "id,pet_name,species,city,region,age_group,listing_type,fee_cents,description,status,created_at";
const fieldStyle = { padding: 10, border: "1px solid #777", borderRadius: 8, background: "transparent", color: "inherit", width: "100%" };

async function submitPet(form: FormData) {
  "use server";
  const db = await createSupabaseServerClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: adult, error: adultError } = await db.from("klin_pet_verified_adults").select("user_id").eq("user_id", user.id).maybeSingle();
  if (adultError || !adult) redirect("/pets?notice=adult");
  const name = String(form.get("pet_name") ?? "").trim();
  const kind = String(form.get("species") ?? "");
  const city = String(form.get("city") ?? "").trim();
  const region = String(form.get("region") ?? "").trim();
  const age = String(form.get("age_group") ?? "");
  const type = String(form.get("listing_type") ?? "");
  const amount = String(form.get("fee") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  if (!name || name.length > 60 || !species.includes(kind) || !ages.includes(age) || !types.includes(type) ||
      !/^[\p{L} .-]{2,80}$/u.test(city) || !/^[\p{L} .-]{2,80}$/u.test(region) ||
      !/^\d{1,5}(\.\d{1,2})?$/.test(amount) || Number(amount) > 10000 || !description || description.length > 1000 ||
      /https?:|www\.|@|\d{3}[- .]?\d{3}[- .]?\d{4}/i.test(name + " " + description)) redirect("/pets?notice=invalid");
  const { error } = await db.from("klin_pet_listings").insert({pet_name:name,species:kind,city,region,age_group:age,listing_type:type,fee_cents:Math.round(Number(amount)*100),description});
  if (error) redirect("/pets?notice=error");
  revalidatePath("/pets");
  redirect("/pets?notice=submitted");
}

export default async function PetsPage({ searchParams }: {searchParams: Promise<{city?:string;region?:string;species?:string;notice?:string}>}) {
  const p = await searchParams;
  const db = await createSupabaseServerClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const city = typeof p.city === "string" ? p.city.trim().slice(0,80) : "";
  const region = typeof p.region === "string" ? p.region.trim().slice(0,80) : "";
  const kind = typeof p.species === "string" && species.includes(p.species) ? p.species : "";
  let query = db.from("klin_pet_listings").select(columns).eq("status","published").order("created_at",{ascending:false}).limit(60);
  if (/^[\p{L} .-]{2,80}$/u.test(city)) query = query.ilike("city",city);
  if (/^[\p{L} .-]{2,80}$/u.test(region)) query = query.ilike("region",region);
  if (kind) query = query.eq("species",kind);
  const [list, adult, pending] = await Promise.all([query,db.from("klin_pet_verified_adults").select("user_id").eq("user_id",user.id).maybeSingle(),db.from("klin_pet_listings").select(columns).neq("status","published").order("created_at",{ascending:false}).limit(30)]);
  const notice = typeof p.notice === "string" ? ({submitted:"Listing submitted for review. It is not public yet.",adult:"An adult must be verified by Klin before posting.",invalid:"Check the fields. Do not include contact details or links.",error:"Unable to submit. Try again later."} as Record<string,string>)[p.notice] : "";
  return <AppShell userEmail={user.email ?? ""}><main className="klin-dashboard" style={{display:"grid",gap:24}}>
    <section className="klin-dashboard-welcome"><div><div className="klin-eyebrow">KLIN PETS</div><h1>Find a new friend</h1><p>Browse pets for adoption, rehoming or sale by city and state. Ask a parent or guardian before arranging to meet a seller.</p></div></section>
    {notice && <p role="status">{notice}</p>}
    <section><h2>Find pets near you</h2><form method="get" action="/pets" style={{display:"grid",gap:12,gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))"}}>
      <label>City<input name="city" defaultValue={city} maxLength={80} placeholder="Your city" style={fieldStyle}/></label>
      <label>State or region<input name="region" defaultValue={region} maxLength={80} placeholder="State or region" style={fieldStyle}/></label>
      <label>Animal<select name="species" defaultValue={kind} style={fieldStyle}><option value="">All pets</option>{species.map(s=><option key={s}>{s}</option>)}</select></label>
      <button type="submit" style={fieldStyle}>Search pets</button>
    </form><p><Link href="/pets">Clear filters</Link> · City/state matches only; your precise location is not collected.</p></section>
    <section aria-label="Pet results"><h2>Available pets</h2>{list.error ? <p role="alert">Pet listings are temporarily unavailable.</p> : !list.data?.length ? <p>No approved pets match your search yet.</p> : <div className="klin-highlight-grid">{list.data.map(pet=><article className="klin-highlight-card" key={pet.id}><h3>{pet.pet_name}</h3><p>{pet.species} · {pet.age_group} · {pet.city}, {pet.region}</p><strong>{pet.listing_type} · {pet.fee_cents===0?"No fee":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(pet.fee_cents/100)}</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{pet.description}</p><small>Ask a verified adult for help. No direct payments or stranger messaging here.</small></article>)}</div>}</section>
    <section><h2>List a pet</h2>{adult.error ? <p>Adult verification is unavailable.</p> : !adult.data ? <p>Only verified adults can submit listings. A parent or guardian can request verification through Klin support.</p> : <form action={submitPet} style={{display:"grid",gap:12,maxWidth:680}}>
      <label>Pet name<input name="pet_name" required maxLength={60} style={fieldStyle}/></label>
      <label>Animal<select name="species" style={fieldStyle}>{species.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>City<input name="city" required maxLength={80} style={fieldStyle}/></label><label>State or region<input name="region" required maxLength={80} style={fieldStyle}/></label>
      <label>Age<select name="age_group" style={fieldStyle}>{ages.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Listing type<select name="listing_type" style={fieldStyle}>{types.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Fee (USD)<input name="fee" type="number" min="0" max="10000" step="0.01" defaultValue="0" required style={fieldStyle}/></label>
      <label>Pet care, temperament and health details<textarea name="description" required maxLength={1000} rows={5} style={fieldStyle}/></label>
      <p>Do not include your address, phone, email, payment links or personal information. Every listing requires approval. Only lawful domestic pet listings are permitted.</p>
      <button type="submit" style={fieldStyle}>Submit for review</button>
    </form>}
    {pending.data?.length ? <div><h3>Your submissions</h3>{pending.data.map(pet=><p key={pet.id}>{pet.pet_name} — {pet.status}</p>)}</div>:null}</section>
    <section><h2>Stay safe</h2><p>Never meet a seller alone, send deposits to strangers or share your home address. An adult should verify the pet's health, ownership and local rules before adoption or purchase.</p><a href="mailto:support@klin.help?subject=Klin%20Pets%20support">Contact Klin support</a></section>
  </main></AppShell>;
}
