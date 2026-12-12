"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import MangaPlayback from "@/components/workspace/MangaPlayback";
import MangaBatchProduction from "@/components/workspace/MangaBatchProduction";
import MangaPageTurn,{type PageTurnDirection} from "@/components/workspace/MangaPageTurn";
import MangaLettering from "@/components/workspace/MangaLettering";
import BlueDemonLetteringEditor from "@/components/workspace/BlueDemonLetteringEditor";
import {useBlueDemonPrefs} from "@/components/workspace/useBlueDemonPrefs";
import {adjacentPage,parsePositionKey,positionKey,type ReadingPosition} from "@/lib/manga-reading-progress";
import {blueDemonReadLines} from "@/lib/blue-demon-dialogue";
import {BLUE_DEMON_CHAPTER_PLAN,BLUE_DEMON_PAGE_COUNT,blueDemonPagePrompt,type MangaLanguage} from "@/lib/blue-demon-pages";
type Job={id:string;kind:string;state:string;url?:string|null;mime?:string};
type MediaInfo={jobs?:Job[];imageShared?:boolean;imageCost?:number;imageLimit?:number;sharedImageLimit?:number;error?:string};
const COUNTS=BLUE_DEMON_CHAPTER_PLAN.map(c=>c.pages.length);
export default function BlueDemonProduction({jobIds,profileKey,artProductionEnabled=false}:{jobIds:string[][]|null;profileKey:string;artProductionEnabled?:boolean}){
 const {saved,setSaved,ready}=useBlueDemonPrefs(profileKey,COUNTS);
 const {chapter,page}=saved.position,language=saved.language;
 const setLanguage=(next:MangaLanguage)=>setSaved(p=>({...p,language:next}));
 const currentKey=positionKey(saved.position),nextPosition=adjacentPage(saved.position,1,COUNTS),previousPosition=adjacentPage(saved.position,-1,COUNTS);
 const touch=useRef<{x:number;y:number}|null>(null);
 const [activeLine,setActiveLine]=useState<number|null>(null);
 const [info,setInfo]=useState<MediaInfo|null>(null),[source,setSource]=useState(""),[allowCanva,setAllowCanva]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[image,setImage]=useState<string|null>(null),[currentState,setCurrentState]=useState<string|null>(null),[approved,setApproved]=useState(false);
 const [completed,setCompleted]=useState<string[]>([]);
 const [batchRefresh,setBatchRefresh]=useState(0);
 const [turn,setTurn]=useState<PageTurnDirection>(null);
 const lock=useRef(false);
 const c=BLUE_DEMON_CHAPTER_PLAN[chapter],id=jobIds?.[chapter]?.[page],ja=language==="ja";
 const words=(j:string,e:string)=>ja?j:e;
 const readLines=blueDemonReadLines(chapter+1,page+1,language);
 useEffect(()=>{if(ready)setSaved(p=>p.visited.includes(currentKey)?p:{...p,visited:[...p.visited,currentKey]});},[ready,currentKey,setSaved]);
 useEffect(()=>{if(!jobIds)return;let active=true;fetch("/api/creative/generate",{cache:"no-store"}).then(r=>r.json()).then((d:MediaInfo)=>{if(active){setInfo(d);const ids=new Set(jobIds.flat());setCompleted((d.jobs??[]).filter(j=>j.state==="ready"&&ids.has(j.id)).map(j=>j.id));}}).catch(()=>{if(active)setMessage("Creation service unavailable.");});return()=>{active=false;};},[jobIds,batchRefresh]);
 useEffect(()=>{setImage(null);setCurrentState(null);if(!id)return;let active=true;fetch("/api/creative/generate?id="+encodeURIComponent(id),{cache:"no-store"}).then(r=>r.json()).then((d:MediaInfo)=>{const j=d.jobs?.find(x=>x.id===id);if(active){setCurrentState(j?.state??(d.error?"unknown":"missing"));setImage(j?.state==="ready"?j.url??null:null);if(j?.state==="ready")setCompleted(old=>old.includes(id)?old:[...old,id]);}}).catch(()=>{if(active)setCurrentState("unknown")});return()=>{active=false;};},[id,batchRefresh]);
 function navigate(target:ReadingPosition|null){if(!ready||busy||!target||positionKey(target)===currentKey)return;setTurn(target.chapter>chapter||(target.chapter===chapter&&target.page>page)?"forward":"backward");setImage(null);setCurrentState(null);setApproved(false);setMessage("");setSaved(p=>({...p,position:target}));}
 function open(next:number){if(next>=0&&next<COUNTS.length)navigate({chapter:next,page:0});}
 function bookmark(){if(!ready||busy)return;setSaved(p=>({...p,bookmarks:p.bookmarks.includes(currentKey)?p.bookmarks.filter(k=>k!==currentKey):[...p.bookmarks,currentKey]}));}
 async function generate(){
  if(!artProductionEnabled||lock.current||!id||!source||source===id||!approved||currentState!=="missing"||!info?.imageShared||!Number.isInteger(info.imageCost))return;
  lock.current=true;setBusy(true);setApproved(false);setMessage("Generating one page in Klin…");
  try{
   const r=await fetch("/api/creative/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,kind:"image",own:false,confirmed:true,expected_cost:info.imageCost,source_image_id:source,allow_canva_source:allowCanva,prompt:blueDemonPagePrompt(chapter+1,page+1)})});
   const d=await r.json();
   if(!r.ok||d.id!==id||typeof d.url!=="string"){setCurrentState("unknown");setMessage(d.error??"No confirmed image. Refresh creation history before retrying.");return;}
   setImage(d.url);setCurrentState("ready");setCompleted(old=>old.includes(id)?old:[...old,id]);setMessage("Image saved privately. Review face consistency, page composition and age suitability before publication.");
  }catch{setCurrentState("unknown");setMessage("Generation status unconfirmed. Refresh and check creation history before retrying.");}finally{lock.current=false;setBusy(false);}
 }
 const sources=(info?.jobs??[]).filter(j=>j.kind==="image"&&j.state==="ready"&&j.id!==id);
 return <main className="klin-guide-page">
 <header className="klin-guide-panel"><small>KLIN ORIGINAL MANGA · 15+</small><h1>{words("青の悪魔","Blue Demon")}</h1><p>{words("日本語が原作。毎週5話の公開予定。","Japanese original. Five chapters per week after approval.")}</p><p>{words("15歳以上向け・非グラフィックな超自然アクション。","Ages 15+ advisory · non-graphic supernatural action.")}</p><Link className="klin-guide-secondary" href="/manga">{words("漫画とアニメ","Klin Mangas and Anime’s")}</Link></header>
 <label>{words("言語","Language")} <select disabled={!ready||busy} value={language} onChange={e=>setLanguage(e.target.value as MangaLanguage)}><option value="ja">日本語（原作）</option><option value="en-US">English (US)</option></select></label>
 <section className="klin-guide-panel" aria-label={words("読書設定","Reading settings")}><h2>{words("読書設定","Reading settings")}</h2><p>{words("閲覧済み","Pages visited")}: {saved.visited.length}/{BLUE_DEMON_PAGE_COUNT} · {words("この端末に保存","Saved on this device")}</p><progress aria-label="Pages visited" value={saved.visited.length} max={BLUE_DEMON_PAGE_COUNT}/><div className="klin-guide-actions"><button type="button" className="klin-guide-secondary" disabled={!ready||busy} aria-pressed={saved.bookmarks.includes(currentKey)} onClick={bookmark}>{saved.bookmarks.includes(currentKey)?words("しおりを外す","Remove bookmark"):words("しおりを追加","Bookmark this page")}</button><label>{words("しおり","Bookmarks")} <select value="" disabled={!ready||busy||!saved.bookmarks.length} onChange={e=>navigate(parsePositionKey(e.target.value,COUNTS))}><option value="">{words("選択","Choose bookmark")}</option>{saved.bookmarks.map(k=>{const p=parsePositionKey(k,COUNTS);return p?<option key={k} value={k}>{words("第","Chapter ")}{p.chapter+1} · {words("ページ","Page")} {p.page+1}</option>:null;})}</select></label><label>{words("拡大","Page zoom")} <select value={saved.zoom} disabled={!ready||busy} onChange={e=>setSaved(p=>({...p,zoom:Number(e.target.value) as 100|125|150}))}>{[100,125,150].map(n=><option key={n} value={n}>{n}%</option>)}</select></label><label>{words("用紙","Paper")} <select value={saved.paper} disabled={!ready||busy} onChange={e=>setSaved(p=>({...p,paper:e.target.value as "light"|"sepia"|"dark"}))}><option value="light">{words("白","White")}</option><option value="sepia">{words("セピア","Sepia")}</option><option value="dark">{words("暗い","Dark")}</option></select></label><label><input type="checkbox" checked={saved.animate} disabled={!ready||busy} onChange={e=>setSaved(p=>({...p,animate:e.target.checked}))}/>{words("ページアニメーション","Page animation")}</label></div><p>{words("前回の位置から再開します。","Resumes your last page on this device. Bookmarks and preferences are not synced across devices.")}</p></section>
 <div className="klin-shop-grid">{BLUE_DEMON_CHAPTER_PLAN.map((entry,i)=><article key={i} className="klin-guide-panel"><small>{words("第"+(i+1)+"話","Chapter "+(i+1))} · {entry.pages.length} {words("ページ","pages")}</small><h3>{ja?entry.ja:entry.title}</h3><button disabled={busy} className="klin-guide-secondary" aria-pressed={chapter===i} onClick={()=>open(i)}>{words("開く","Open")}</button></article>)}</div>
 <MangaPlayback pageKey={chapter+":"+page} language={language} lines={readLines} anchor="blue-demon-current-page" disabled={!ready||busy} hasNext={Boolean(nextPosition)} onNext={()=>navigate(nextPosition)} onActiveLineChange={setActiveLine} characterVoiceControls/>
 <section id="blue-demon-current-page" className="klin-guide-panel" style={{scrollMarginTop:180}}><h2>{ja?c.ja:c.title}</h2><p>{words("ページ","Page")} {page+1}/{c.pages.length} · {words("制作プレビュー","Production preview")}</p>
 <div tabIndex={0} role="region" aria-label={words("漫画ページ。左で次、右で前。","Manga page. Left arrow or swipe right: next. Right arrow or swipe left: previous.")} style={{overflowX:"auto",touchAction:saved.zoom===100?"pan-y pinch-zoom":"pan-x pan-y pinch-zoom"}} onKeyDown={e=>{if(e.target!==e.currentTarget||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();navigate(e.key==="ArrowLeft"?nextPosition:previousPosition);}}} onPointerDown={e=>{touch.current=e.pointerType==="touch"&&e.isPrimary?{x:e.clientX,y:e.clientY}:null;}} onPointerCancel={()=>{touch.current=null;}} onPointerUp={e=>{const start=touch.current;touch.current=null;if(!start||saved.zoom!==100)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.6)navigate(dx>0?nextPosition:previousPosition);}}><MangaPageTurn pageKey={currentKey} direction={saved.animate?turn:null} zoom={saved.zoom}><div style={{background:saved.paper==="dark"?"#222":saved.paper==="sepia"?"#f4e7cc":"#fafafa",color:saved.paper==="dark"?"#f5f5f5":"#161616",padding:12,border:"2px solid #222",maxWidth:560*saved.zoom/100,width:"100%",boxSizing:"border-box",margin:"auto"}}>
 {image?<img src={image} alt={words("漫画の下絵","Manga page draft")} style={{display:"block",width:"100%",height:"auto",filter:"grayscale(1)"}}/>:<div style={{aspectRatio:"210/297",display:"grid",placeItems:"center",border:"1px dashed #888",textAlign:"center",padding:20}}>{words("イラスト制作待ち","Illustration not yet generated")}</div>}
 <MangaLettering lines={readLines} language={language} activeLine={activeLine}/><small>{words("文字はイラストと別に表示されます。","Bilingual speech-bubble preview. Final panel placement and lettering require review.")}</small></div></MangaPageTurn></div>
 <div className="klin-guide-actions"><button disabled={!ready||busy||!previousPosition} className="klin-guide-secondary" onClick={()=>navigate(previousPosition)}>{words("前のページ","Previous page")}</button><button disabled={!ready||busy||!nextPosition} className="klin-guide-primary" onClick={()=>navigate(nextPosition)}>{words("次のページ","Next page")}</button><label>{words("ページ移動","Jump to page")} <select disabled={!ready||busy} value={page} onChange={e=>navigate({chapter,page:Number(e.target.value)})}>{c.pages.map((_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label></div>
 </section>
 {jobIds&&<BlueDemonLetteringEditor profileKey={profileKey} chapter={chapter+1} page={page+1} language={language} lines={readLines} image={image}/>}
 {jobIds&&!artProductionEnabled&&<section className="klin-guide-panel"><h2>Artwork production deferred</h2><p>The owner has selected a features-first development phase. The 100 final illustrations will be generated only after the reader is ready. No generation or Gem charge is available from this screen during this phase.</p></section>}
 {jobIds&&artProductionEnabled&&<section className="klin-guide-panel"><h2>Private owner production</h2><p>{BLUE_DEMON_PAGE_COUNT} planned pages. {completed.length} confirmed ready in this session/recent history (not a full library count). Artwork stays in your private creation library. No automatic publication.</p>
 <p>Choose an existing approved character-reference image saved in Klin. Do not replace the original reference. Imported chat references must first be available as a ready creation asset. Generation uses the existing image allowance and Gem reservation system.</p>
 <label>Reference image <select disabled={busy} value={source} onChange={e=>{setSource(e.target.value);setApproved(false)}}><option value="">Choose a reference</option>{sources.map(j=><option key={j.id} value={j.id}>{j.id}</option>)}</select></label>
 <label>Or enter an existing private creation ID <input disabled={busy} value={source} onChange={e=>{setSource(e.target.value.trim());setApproved(false)}} placeholder="Ready reference image ID"/></label>
 <label><input type="checkbox" disabled={busy} checked={allowCanva} onChange={e=>{setAllowCanva(e.target.checked);setApproved(false)}}/> Allow approved reference-image fallback if available</label>
 <p>Image service: {info?.imageShared?"available":info?"not configured":"checking"} · Price: {info?.imageCost??"unknown"} Gems per image · Page state: {currentState??"checking"}</p>
 <label><input type="checkbox" disabled={busy||!info?.imageShared} checked={approved} onChange={e=>setApproved(e.target.checked)}/> Approve one generation at the displayed Gem price</label>
 <button className="klin-guide-primary" disabled={busy||!approved||!source||source===id||currentState!=="missing"||!info?.imageShared||!Number.isInteger(info.imageCost)} onClick={()=>void generate()}>{busy?"Generating…":"Generate this manga page in Klin"}</button>
 {jobIds&&source&&<MangaBatchProduction key={chapter+":"+page+":"+source+":"+allowCanva+":"+info?.imageCost} jobs={jobIds[chapter].slice(page).map((id,i)=>({id,prompt:blueDemonPagePrompt(chapter+1,page+i+1),source}))} cost={info?.imageCost} available={Boolean(info?.imageShared)} disabled={busy} allowCanva={allowCanva} onBusy={setBusy} onRefresh={()=>setBatchRefresh(n=>n+1)}/>}
 <p role="status">{message}</p><p>Stopped, blocked, pending or ambiguous results must be reconciled before any retry. A saved image is a draft, not approved for publication. No automatic charge for the rest of the chapter.</p>
 </section>}
 <p>{words("公開前の制作版です。完成原稿ではありません。","Private production preview. Finished manga artwork, editorial review and age-appropriate publication are pending.")}</p>
 </main>;
}
