"use client";
import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import Link from "next/link";
type Project={id:string;title:string;project_type:string;content_reference?:string|null};
type Submission={id:string;owner_user_id:string;title:string;project_type:string;preview_url:string;description:string;review_status:string;withdrawn:boolean;creator_decision:string};
type Review={id:string;submission_id:string;reviewer_user_id:string;rating:number;feedback:string};
function safeHref(value:string){try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}}
function RatingForm({onSubmit,disabled}:{onSubmit:(rating:number,feedback:string)=>Promise<boolean>;disabled:boolean}){
 const [rating,setRating]=useState(5),[feedback,setFeedback]=useState("");
 return <form className="klin-guide-form" onSubmit={async e=>{e.preventDefault();if(await onSubmit(rating,feedback))setFeedback("");}}>
 <label>Rating<select value={rating} onChange={e=>setRating(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} of 5 stars</option>)}</select></label>
 <label>What worked? What should improve?<textarea required rows={3} maxLength={2000} value={feedback} onChange={e=>setFeedback(e.target.value)}/></label><button className="module-submit" disabled={disabled}>Submit review</button></form>;
}
export default function KlinSocialTesting(){
 const [projects,setProjects]=useState<Project[]>([]),[submissions,setSubmissions]=useState<Submission[]>([]),[reviews,setReviews]=useState<Review[]>([]),[viewer,setViewer]=useState("");
 const [projectId,setProjectId]=useState(""),[preview,setPreview]=useState(""),[description,setDescription]=useState(""),[tab,setTab]=useState<"discover"|"mine">("discover");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{setLoading(true);setError("");try{
 const [feed,p]=await Promise.all([fetch("/api/social/testing",{cache:"no-store"}),fetch("/api/projects",{cache:"no-store"})]);const f=await feed.json();const list=await p.json();
 if(!feed.ok||!p.ok)throw new Error(f.error||list.error||"Unable to load testing feed.");
 setViewer(f.viewer);setSubmissions(f.submissions??[]);setReviews(f.reviews??[]);setProjects(list.projects??[]);
 }catch(e){setError(e instanceof Error?e.message:"Unable to load testing feed.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 async function action(data:Record<string,unknown>){setBusy(true);setMessage("");setError("");try{const r=await fetch("/api/social/testing",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const d=await r.json();if(!r.ok)throw new Error(d.error||"Action failed.");setMessage(d.message||"Saved.");await load();return true;}catch(e){setError(e instanceof Error?e.message:"Action failed.");return false;}finally{setBusy(false);}}
 async function submit(e:FormEvent){e.preventDefault();if(await action({action:"submit",project_id:projectId,preview_url:preview,description})){setTab("mine");setProjectId("");setPreview("");setDescription("");}}
 const visible=submissions.filter(s=>tab==="mine"?s.owner_user_id===viewer:s.owner_user_id!==viewer&&s.review_status==="approved"&&!s.withdrawn);
 return <main className="klin-guide-page">
 <header className="klin-guide-hero"><div><small>KLIN CREATOR COMMUNITY</small><h1>Klin Social</h1><p>Discover test versions of websites, apps, games and other creations. Give feedback before creators decide whether to publish.</p></div><button className="klin-guide-secondary" onClick={()=>void load()} disabled={loading||busy}>Refresh</button></header>
 <section className="klin-guide-panel"><div><strong>Test → rate → improve → creator decides</strong><p>Testing requires the creator&apos;s permission and moderation. Opening a preview does not publish the project. External previews are third-party websites; never enter private credentials or payment information.</p></div></section>
 <div className="klin-guide-steps"><div><b>1</b><span><strong>Choose a project</strong><small>Pick your own creation or discover a test.</small></span></div><div><b>2</b><span><strong>Test and rate</strong><small>Open the preview and share helpful feedback.</small></span></div><div><b>3</b><span><strong>Improve or publish</strong><small>Creators decide their next step after feedback.</small></span></div></div><section className="klin-guide-panel"><h2>Submit your creation for testing</h2><p>Choose a project you own. Use a public HTTPS test link that you are authorized to share. Do not include secrets or private invite tokens.</p>
 <form className="klin-email-form" onSubmit={submit}><label>Your project<select required value={projectId} onChange={e=>{setProjectId(e.target.value);setPreview(projects.find(p=>p.id===e.target.value)?.content_reference??"");}}><option value="">Choose a project</option>{projects.map(p=><option value={p.id} key={p.id}>{p.title} — {p.project_type}</option>)}</select></label>
 <label>Preview URL<input required type="url" maxLength={2048} placeholder="https://your-preview.example" value={preview} onChange={e=>setPreview(e.target.value)}/></label>
 <label>What should people test?<textarea rows={3} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
 <button className="klin-guide-primary" disabled={busy||!projectId}>Submit for moderation</button>{projects.length===0&&<Link href="/builder">Create a project first</Link>}</form></section>
 {error&&<p className="klin-testing-error" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <div className="klin-guide-tabs"><button className={tab==="discover"?"active":""} onClick={()=>setTab("discover")}>Discover & test</button><button className={tab==="mine"?"active":""} onClick={()=>setTab("mine")}>My submissions & ratings</button></div>
 {loading?<div className="klin-guide-empty">Loading testing feed…</div>:visible.length===0?<div className="klin-guide-empty">{tab==="mine"?"No submissions yet.":"No moderated test projects available yet."}</div>:<div className="klin-shop-grid">{visible.map(s=>{const own=s.owner_user_id===viewer;const list=reviews.filter(r=>r.submission_id===s.id);const rated=list.some(r=>r.reviewer_user_id===viewer);const href=safeHref(s.preview_url);return <article className="klin-shop-card" key={s.id}>
 <small>{s.project_type.toUpperCase()} · {s.withdrawn?"Withdrawn":s.review_status}</small><h2>{s.title}</h2><p>{s.description}</p>
 {href&&!s.withdrawn&&<a href={href} target="_blank" rel="noopener noreferrer nofollow">Open external test preview</a>}
 {own?<><strong>{list.length?((list.reduce((sum,r)=>sum+r.rating,0)/list.length).toFixed(1)+" / 5 · "+list.length+" loaded review(s)"):"No feedback yet"}</strong>{list.map(r=><div key={r.id}><strong>{r.rating}/5</strong><p>{r.feedback}</p></div>)}<p>Creator decision: {s.creator_decision.replaceAll("_"," ")}</p>
 {!s.withdrawn&&<><button className="module-submit" disabled={busy} onClick={()=>void action({action:"decide",submission_id:s.id,decision:"revise"})}>Keep improving</button><button className="module-submit" disabled={busy} onClick={()=>void action({action:"decide",submission_id:s.id,decision:"request_publish"})}>Record intent to publish</button><button className="module-submit" disabled={busy} onClick={()=>void action({action:"withdraw",submission_id:s.id})}>Withdraw test</button></>}
 </>:rated?<p>Your review has been submitted.</p>:<RatingForm disabled={busy} onSubmit={(rating,feedback)=>action({action:"rate",submission_id:s.id,rating,feedback})}/>}</article>})}</div>}
 </main>;
}
