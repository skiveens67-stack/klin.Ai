import SharedArt from "@/components/workspace/SharedArt";
import {qaOwner} from "@/lib/klin-qa-owner";
import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
export default async function ArtLibraryPage({searchParams}:{searchParams:Promise<{page?:string}>}){
 const user=await requireAuthenticatedUser();
 const raw=Number((await searchParams).page??1);const page=Number.isSafeInteger(raw)?Math.max(1,Math.min(raw,10000)):1;
 const db=createSupabaseAdminClient();
 const {data:rows,error,count}=await db.from("klin_media_generations").select("id,created_at",{count:"exact"}).eq("user_id",user.id).eq("kind","image").eq("state","ready").order("created_at",{ascending:false}).range((page-1)*24,page*24-1);
 const saved=await Promise.all((rows??[]).map(async row=>{const {data}=await db.storage.from("klin-generated-media").createSignedUrl(user.id+"/"+row.id,900);return {...row,url:data?.signedUrl??null}}));
 return <AppShell userEmail={user.email??""}><main style={{padding:"20px 16px 40px",maxWidth:980,margin:"0 auto",width:"100%",color:"#e9f5ff"}}>
 <h1>My saved pictures</h1><p>Find the pictures you created and saved in your account.</p>
 {await qaOwner()&&<SharedArt owner={true} images={(rows??[]).map(r=>({id:r.id}))}/>}
 <h2 style={{marginTop:30}}>My generated images</h2><p>Reopen your own saved creations for free. These are private to your account.</p>{error?<p role="status">Could not load your saved images.</p>:saved.length===0?<p>No saved images on this page.</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:12}}>{saved.map(art=>art.url?<article key={art.id} style={{background:"#14283e",border:"1px solid #385875",borderRadius:12,padding:8}}><a href={art.url} target="_blank" rel="noopener noreferrer"><img src={art.url} alt="Your saved generated image" loading="lazy" style={{width:"100%",aspectRatio:"1",objectFit:"contain",borderRadius:8}}/>Open saved image</a><p style={{fontSize:12}}>{new Date(art.created_at).toLocaleDateString("en-US")}</p></article>:null)}</div>}<nav style={{display:"flex",gap:15,marginTop:12}}>{page>1&&<a href={"/art-library?page="+(page-1)}>Previous</a>}{(count??0)>page*24&&<a href={"/art-library?page="+(page+1)}>Next</a>}</nav><p style={{fontSize:12,color:"#a9c7dd"}}>Your saved pictures stay in your account unless you choose to share them through an approved feature.</p></main></AppShell>;
}
