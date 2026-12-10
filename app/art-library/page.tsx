import SharedArt from "@/components/workspace/SharedArt";
import {qaOwner} from "@/lib/klin-qa-owner";
import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {libraryArt} from "@/lib/klin-art-library";
export const dynamic="force-dynamic";
export default async function ArtLibraryPage({searchParams}:{searchParams:Promise<{page?:string}>}){
 const user=await requireAuthenticatedUser();
 const raw=Number((await searchParams).page??1);const page=Number.isSafeInteger(raw)?Math.max(1,Math.min(raw,10000)):1;
 const db=createSupabaseAdminClient();
 const {data:rows,error,count}=await db.from("klin_media_generations").select("id,created_at",{count:"exact"}).eq("user_id",user.id).eq("kind","image").eq("state","ready").order("created_at",{ascending:false}).range((page-1)*24,page*24-1);
 const saved=await Promise.all((rows??[]).map(async row=>{const {data}=await db.storage.from("klin-generated-media").createSignedUrl(user.id+"/"+row.id,900);return {...row,url:data?.signedUrl??null}}));
 return <AppShell userEmail={user.email??""}><main style={{padding:"20px 16px 40px",maxWidth:980,margin:"0 auto",width:"100%",color:"#e9f5ff"}}>
 <small style={{color:"#91c9ef",letterSpacing:1.5}}>KLIN CREATIVE</small><h1>Saved art library</h1><p>Real photographs with verified reuse licenses. Open or save a photo without an image-generation request or a Gem charge. New custom images use available authorized providers. Your private saved images are listed separately below.</p>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:12}}>{libraryArt.map(art=><article key={art.id} style={{background:"#14283e",border:"1px solid #385875",borderRadius:16,padding:10,overflow:"hidden"}}>
 <a href={"/api/art-library/"+art.id} target="_blank" rel="noopener noreferrer"><img src={"/api/art-library/"+art.id} alt={art.description} style={{width:"100%",aspectRatio:"1",objectFit:"cover",borderRadius:10}}/></a><h3 style={{margin:"10px 0 3px"}}>{art.title}</h3><p style={{fontSize:12,minHeight:32,color:"#a9c7dd"}}>{art.description}</p><a href={"/api/art-library/"+art.id} download={"klin-"+art.id+".jpg"} style={{display:"inline-block",padding:"8px 12px",background:"#24476a",color:"#e3f4ff",borderRadius:9,textDecoration:"none"}}>Save photo</a><p style={{fontSize:12}}>Photo: {art.author} · <a href={art.licenseUrl} target="_blank" rel="noopener noreferrer">{art.license}</a> · <a href={art.source} target="_blank" rel="noopener noreferrer">Original source</a>. Resized for display.</p></article>)}</div>
 <SharedArt owner={!!await qaOwner()} images={(rows??[]).map(r=>({id:r.id}))}/>
 <h2 style={{marginTop:30}}>My generated images</h2><p>Reopen your own saved creations for free. These are private to your account.</p>{error?<p role="status">Could not load your saved images.</p>:saved.length===0?<p>No saved images on this page.</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:12}}>{saved.map(art=>art.url?<article key={art.id} style={{background:"#14283e",border:"1px solid #385875",borderRadius:12,padding:8}}><a href={art.url} target="_blank" rel="noopener noreferrer"><img src={art.url} alt="Your saved generated image" loading="lazy" style={{width:"100%",aspectRatio:"1",objectFit:"contain",borderRadius:8}}/>Open saved image</a><p style={{fontSize:12}}>{new Date(art.created_at).toLocaleDateString("en-US")}</p></article>:null)}</div>}<nav style={{display:"flex",gap:15,marginTop:12}}>{page>1&&<a href={"/art-library?page="+(page-1)}>Previous</a>}{(count??0)>page*24&&<a href={"/art-library?page="+(page+1)}>Next</a>}</nav><p style={{fontSize:12,color:"#a9c7dd"}}>Library photographs and shared artwork are existing media, not fresh AI generation. You can reuse it across accounts without accessing anyone else&apos;s private media.</p></main></AppShell>;
}
