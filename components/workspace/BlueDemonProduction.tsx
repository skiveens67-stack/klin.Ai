"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import MangaPlayback from "@/components/workspace/MangaPlayback";
import MangaBatchProduction from "@/components/workspace/MangaBatchProduction";
import MangaPageTurn,{type PageTurnDirection} from "@/components/workspace/MangaPageTurn";
import {blueDemonReadLines} from "@/lib/blue-demon-dialogue";
import {BLUE_DEMON_CHAPTER_PLAN,BLUE_DEMON_PAGE_COUNT,blueDemonPagePrompt,type MangaLanguage} from "@/lib/blue-demon-pages";
type Job={id:string;kind:string;state:string;url?:string|null;mime?:string};
type MediaInfo={jobs?:Job[];imageShared?:boolean;imageCost?:number;imageLimit?:number;sharedImageLimit?:number;error?:string};
export default function BlueDemonProduction({jobIds}:{jobIds:string[][]|null}){
 const [language,setLanguage]=useState<MangaLanguage>("ja"),[chapter,setChapter]=useState(0),[page,setPage]=useState(0);
 const [info,setInfo]=useState<MediaInfo|null>(null),[source,setSource]=useState(""),[allowCanva,setAllowCanva]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[image,setImage]=useState<string|null>(null),[currentState,setCurrentState]=useState<string|null>(null),[approved,setApproved]=useState(false);
 const [completed,setCompleted]=useState<string[]>([]);
 const [batchRefresh,setBatchRefresh]=useState(0);
 const [turn,setTurn]=useState<PageTurnDirection>(null);
 const lock=useRef(false);
 const c=BLUE_DEMON_CHAPTER_PLAN[chapter],id=jobIds?.[chapter]?.[page],ja=language==="ja";
 const words=(j:string,e:string)=>ja?j:e;
 const readLines=blueDemonReadLines(chapter+1,page+1,language);
 useEffect(()=>{if(!jobIds)return;let active=true;fetch("/api/creative/generate",{cache:"no-store"}).then(r=>r.json()).then((d:MediaInfo)=>{if(active){setInfo(d);const ids=new Set(jobIds.flat());setCompleted((d.jobs??[]).filter(j=>j.state==="ready"&&ids.has(j.id)).map(j=>j.id));}}).catch(()=>{if(active)setMessage("Creation service unavailable.");});return()=>{active=false;};},[jobIds,batchRefresh]);
 useEffect(()=>{setImage(null);setCurrentState(null);if(!id)return;let active=true;fetch("/api/creative/generate?id="+encodeURIComponent(id),{cache:"no-store"}).then(r=>r.json()).then((d:MediaInfo)=>{const j=d.jobs?.find(x=>x.id===id);if(active){setCurrentState(j?.state??(d.error?"unknown":"missing"));setImage(j?.state==="ready"?j.url??null:null);if(j?.state==="ready")setCompleted(old=>old.includes(id)?old:[...old,id]);}}).catch(()=>{if(active)setCurrentState("unknown")});return()=>{active=false;};},[id,batchRefresh]);
 function go(next:number){if(busy||next===page||next<0||next>=c.pages.length)return;setTurn(next>page?"forward":"backward");setImage(null);setCurrentState(null);setPage(next);setApproved(false);setMessage("");}
 function open(next:number){if(busy||next<0||next>=BLUE_DEMON_CHAPTER_PLAN.length||(next===chapter&&page===0))return;setTurn(next>chapter?"forward":"backward");setImage(null);setCurrentState(null);setChapter(next);setPage(0);setApproved(false);setMessage("");}
 async function generate(){
  if(lock.current||!id||!source||source===id||!approved||currentState!=="missing"||!info?.imageShared||!Number.isInteger(info.imageCost))return;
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
 <label>{words("言語","Language")} <select value={language} onChange={e=>setLanguage(e.target.value as MangaLanguage)}><option value="ja">日本語（原作）</option><option value="en-US">English (US)</option></select></label>
 <div className="klin-shop-grid">{BLUE_DEMON_CHAPTER_PLAN.map((entry,i)=><article key={i} className="klin-guide-panel"><small>{words("第"+(i+1)+"話","Chapter "+(i+1))} · {entry.pages.length} {words("ページ","pages")}</small><h3>{ja?entry.ja:entry.title}</h3><button disabled={busy} className="klin-guide-secondary" aria-pressed={chapter===i} onClick={()=>open(i)}>{words("開く","Open")}</button></article>)}</div>
 <MangaPlayback pageKey={chapter+":"+page} language={language} lines={readLines} anchor="blue-demon-current-page" disabled={busy} hasNext={page<c.pages.length-1||chapter<BLUE_DEMON_CHAPTER_PLAN.length-1} onNext={()=>{if(page<c.pages.length-1)go(page+1);else if(chapter<BLUE_DEMON_CHAPTER_PLAN.length-1)open(chapter+1);}}/>
 <section id="blue-demon-current-page" className="klin-guide-panel" style={{scrollMarginTop:180}}><h2>{ja?c.ja:c.title}</h2><p>{words("ページ","Page")} {page+1}/{c.pages.length} · {words("制作プレビュー","Production preview")}</p>
 <MangaPageTurn pageKey={chapter+":"+page} direction={turn}><div style={{background:"#fafafa",color:"#161616",padding:12,border:"2px solid #222",maxWidth:560,margin:"auto"}}>
 {image?<img src={image} alt={words("漫画の下絵","Manga page draft")} style={{display:"block",width:"100%",height:"auto",filter:"grayscale(1)"}}/>:<div style={{aspectRatio:"210/297",display:"grid",placeItems:"center",border:"1px dashed #888",textAlign:"center",padding:20}}>{words("イラスト制作待ち","Illustration not yet generated")}</div>}
 <div lang={language} style={{fontSize:18,lineHeight:1.6}}>{readLines.length?readLines.map((l,i)=><p key={i}><small style={{display:"block"}}>{l.speaker}</small>{l.text}</p>):<p>{ja?"……":"…"}</p>}</div><small>{words("文字はイラストと別に表示されます。","Draft caption is separate from artwork; final dialogue lettering awaits review.")}</small></div></MangaPageTurn>
 <div className="klin-guide-actions"><button disabled={busy||page===0} className="klin-guide-secondary" onClick={()=>go(page-1)}>{words("前のページ","Previous page")}</button><button disabled={busy||page===c.pages.length-1} className="klin-guide-primary" onClick={()=>go(page+1)}>{words("次のページ","Next page")}</button><button disabled={busy||chapter===4} className="klin-guide-secondary" onClick={()=>open(chapter+1)}>{words("次の話","Next chapter")}</button></div>
 </section>
 {jobIds&&<section className="klin-guide-panel"><h2>Private owner production</h2><p>{BLUE_DEMON_PAGE_COUNT} planned pages. {completed.length} confirmed ready in this session/recent history (not a full library count). Artwork stays in your private creation library. No automatic publication.</p>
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
