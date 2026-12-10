"use client";
import {useEffect,useRef,useState} from "react";
import {CompanionDock,type KlinieMood} from "@/components/chat/ChatCreation";
import PreviewTermsGate from "@/components/legal/PreviewTermsGate";
import SectionAdBanner from "@/components/ads/SectionAdBanner";
import type {ReactNode} from "react";
import type {LucideIcon} from "lucide-react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import AccountAvatar from "@/components/account/AccountAvatar";
import OfflineSupport from "@/components/offline/OfflineSupport";
import {Menu,X,SquarePen,History,MessageCircle,BriefcaseBusiness,Settings,UserRound,WalletCards,Bell,HelpCircle,LogOut,Store,Tv,Users,Hammer,Search} from "lucide-react";
type Item={label:string;href:string;icon:LucideIcon};
const items:Item[]=[
 {label:"Chat",href:"/chat",icon:MessageCircle},{label:"Work",href:"/work",icon:BriefcaseBusiness},{label:"Shop",href:"/shop",icon:Store},{label:"Build a business",href:"/builder?type=business",icon:Hammer},{label:"Klin TV",href:"/tv",icon:Tv},{label:"Klin Social",href:"/social",icon:Users},{label:"Avatar Shop",href:"/avatar-shop",icon:UserRound},{label:"Games",href:"/games",icon:Tv},{label:"Find a job",href:"/workforce?tab=find",icon:Search},{label:"Find employees",href:"/workforce?tab=hire",icon:Users},{label:"Creator Group",href:"/creator-groups",icon:Users},{label:"Family Hub",href:"/family",icon:Users},{label:"Klin Gives Back",href:"/gives-back",icon:HelpCircle},{label:"Appeals",href:"/appeals",icon:HelpCircle},{label:"Developer API",href:"/developer",icon:Settings},{label:"Chat plugins",href:"/chat-plugins",icon:Settings},{label:"Domains",href:"/domains",icon:Search},{label:"Account",href:"/account",icon:UserRound},{label:"Wallet & payment plans",href:"/wallet",icon:WalletCards},{label:"Earn Gems",href:"/rewards",icon:WalletCards},{label:"Ads Studio",href:"/ads",icon:Tv},{label:"Saved art library",href:"/art-library",icon:Store},{label:"Notifications",href:"/notifications",icon:Bell},{label:"Settings",href:"/settings",icon:Settings}];
export default function AppShell({userEmail,children}:{userEmail:string;children:ReactNode}){
 const pathname=usePathname();
 const [chatMood,setChatMood]=useState<KlinieMood>("idle"),[chatReaction,setChatReaction]=useState(0);
 useEffect(()=>{const listen=(event:Event)=>{const mood=(event as CustomEvent<{mood:KlinieMood}>).detail?.mood;if(["idle","joy","sad","surprise","angry","safe","proud","think","wave","tired","walk","walkdog","run","sleep","laugh","cry","dance","flip","glide","human","exit","sit","spin","dogsit","dogstand","dogpaw","dogwave","dogjump","dogspin","dogbow","dogsleep","dogbark","doglook","dogrun","dogwalk","dogroll","dogstretch","dogfetch","dogpet","dogfeed","dogplay"].includes(mood)){setChatMood(mood);setChatReaction(n=>n+1)}};window.addEventListener("klin:reaction",listen);return()=>window.removeEventListener("klin:reaction",listen)},[]);
 const [companionExpanded,setCompanionExpanded]=useState(true);
 const [showCompanion,setShowCompanion]=useState(true),[guide,setGuide]=useState<{label:string;phase:number}|null>(null);const guideTimers=useRef<number[]>([]);
 useEffect(()=>{const read=()=>{try{setShowCompanion(localStorage.getItem("klin-chat-companion")!=="off")}catch{}};read();window.addEventListener("klin:companion:preference",read);return()=>window.removeEventListener("klin:companion:preference",read)},[]);
 useEffect(()=>{const clear=()=>{guideTimers.current.forEach(window.clearTimeout);guideTimers.current=[]};const help=(event:Event)=>{const requested=(event as CustomEvent<{target?:string}>).detail?.target;const target=requested==="/promote"?"/ads":requested;const item=items.find(i=>i.href===target);if(!item&&target!=="sidebar"&&target!=="/rewards"&&target!=="/promote")return;clear();const label=item?.label||(target==="sidebar"?"Navigation":target==="/rewards"?"Earn Gems":"Promotions");setGuide({label,phase:1});guideTimers.current.push(window.setTimeout(()=>{setOpen(true);setGuide({label,phase:2})},1100),window.setTimeout(()=>{setGuide({label,phase:3});if(target!=="sidebar"){const link=Array.from(document.querySelectorAll<HTMLAnchorElement>("a[data-klin-nav]")).find(a=>a.getAttribute("href")===target);link?.scrollIntoView({block:"nearest"});link?.focus({preventScroll:true});if(link)link.click();}},2300),window.setTimeout(()=>setGuide(null),4800));};window.addEventListener("klin:guide",help);return()=>{clear();window.removeEventListener("klin:guide",help)}},[]);
 const [open,setOpen]=useState(false),[signingOut,setSigningOut]=useState(false),[error,setError]=useState(""),[name,setName]=useState("");
 const chat=pathname==="/chat"||pathname.startsWith("/chat/");
 const shellRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!chat)return;
  const el=shellRef.current;if(!el)return;
  const vv=window.visualViewport;let frame=0;
  const update=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
   const height=vv?.height??window.innerHeight,scale=vv?.scale??1;
   // Preserve user pinch zoom; track the actual viewport only at normal scale.
   if(Math.abs(scale-1)>.03)return;
   const editing=document.activeElement instanceof HTMLTextAreaElement||document.activeElement instanceof HTMLInputElement&&["text","search","email","password","tel","url"].includes(document.activeElement.type);const keyboard=window.innerHeight-height>100||(editing&&height<500);
   el.style.setProperty("--klin-visible-height",Math.round(height)+"px");
   el.style.setProperty("--klin-visible-top",Math.round(vv?.offsetTop??0)+"px");
   el.dataset.keyboard=keyboard?"open":"closed";
  })};
  const root=document.documentElement,body=document.body;
  root.classList.add("klin-chat-viewport");body.classList.add("klin-chat-viewport");
  update();vv?.addEventListener("resize",update);vv?.addEventListener("scroll",update);window.addEventListener("resize",update);window.addEventListener("orientationchange",update);document.addEventListener("focusin",update);document.addEventListener("focusout",update);
  return()=>{cancelAnimationFrame(frame);vv?.removeEventListener("resize",update);vv?.removeEventListener("scroll",update);window.removeEventListener("resize",update);window.removeEventListener("orientationchange",update);document.removeEventListener("focusin",update);document.removeEventListener("focusout",update);root.classList.remove("klin-chat-viewport");body.classList.remove("klin-chat-viewport");el.style.removeProperty("--klin-visible-height");el.style.removeProperty("--klin-visible-top");delete el.dataset.keyboard};
 },[chat]);

 useEffect(()=>{setOpen(false)},[pathname]);
 useEffect(()=>{let active=true;fetch("/api/account/profile",{credentials:"same-origin",cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(active&&d?.profile?.username)setName(d.profile.username)}).catch(()=>{});return()=>{active=false}},[]);
 useEffect(()=>{if(!open)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false)};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[open]);
 async function signOut(){setSigningOut(true);setError("");try{const r=await fetch("/api/auth/logout",{method:"POST",credentials:"same-origin"});if(!r.ok)throw new Error("Sign out failed.");window.dispatchEvent(new Event("klin:session-ended"));try{localStorage.setItem("klin-offline-session-ended",crypto.randomUUID())}catch{/* optional cross-tab signal */}window.location.assign("/login")}catch(e){setError(e instanceof Error?e.message:"Sign out failed.");setSigningOut(false)}}
 function chatAction(action:string){setOpen(false);window.dispatchEvent(new Event("klin:chat:"+action))}
 return <div ref={shellRef} className={"klin-clean-shell"+(chat?" klin-clean-chat-shell":"")}>
 {open&&<button className="klin-clean-scrim" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
 {open&&<aside className="klin-clean-drawer" aria-label="Klin navigation">
 <div className="klin-clean-brand"><Link href="/chat" aria-label="Klin home"><img src="/klin-logo.svg" alt="Klin"/></Link><button className="klin-clean-icon" onClick={()=>setOpen(false)} aria-label="Close menu"><X size={20}/></button></div>
 <nav className="klin-clean-nav">{items.map(({label,href,icon:Icon})=><Link data-klin-nav key={href} href={href} onClick={()=>setOpen(false)} aria-current={pathname===href?"page":undefined}><Icon size={19}/><span>{label}</span></Link>)}
 {chat&&<button onClick={()=>chatAction("history")}><History size={19}/><span>Chat history</span></button>}
 <Link href="/legal" onClick={()=>setOpen(false)}><HelpCircle size={19}/><span>Terms &amp; verification</span></Link><a href="mailto:support@klin.help"><HelpCircle size={19}/><span>Help &amp; feedback</span></a></nav>
 <div className="klin-clean-account"><Link href="/settings" onClick={()=>setOpen(false)}><span className="klin-clean-avatar"><AccountAvatar fallback={name||userEmail||"K"}/></span><span className="klin-clean-account-name">{name?"@"+name:userEmail||"Your account"}<small>Manage profile</small></span></Link><button className="klin-clean-icon" disabled={signingOut} onClick={()=>void signOut()} aria-label="Sign out"><LogOut size={18}/></button></div>{error&&<p role="alert">{error}</p>}
 </aside>}
 <div className="klin-clean-column">
 <header className="klin-clean-header">
 <div className="klin-header-brand"><button className="klin-clean-icon" aria-label="Open navigation" onClick={()=>setOpen(true)}><Menu size={20}/></button><Link href="/chat" aria-label="Klin home" className="klin-header-logo"><img src="/klin-logo.svg" alt="Klin"/></Link></div>
 <nav className="klin-clean-switch" aria-label="Workspace mode"><Link href="/chat" className={chat?"active":""} aria-current={chat?"page":undefined}>Chat</Link><Link href="/work" className={!chat?"active":""} aria-current={!chat?"page":undefined}>Work</Link></nav>
 {chat?<button className="klin-clean-icon" onClick={()=>chatAction("new")} aria-label="New chat"><SquarePen size={20}/></button>:<Link className="klin-clean-icon" href="/settings" aria-label="Profile settings"><span className="klin-clean-avatar"><AccountAvatar fallback={name||userEmail||"K"}/></span></Link>}
 </header>
 {showCompanion&&(chat||guide)&&<div className={"klin-companion-header"+(companionExpanded||guide?"":" is-collapsed")}><div className="klin-companion-label"><strong>Klinie &amp; companion</strong><small>{guide?guide.phase===1?"Heading to the menu…":guide.phase===2?"Opening "+guide.label+"…":"Here it is!":"Your AI helper"}</small><button type="button" className="klin-companion-toggle" aria-expanded={!!(companionExpanded||guide)} onClick={()=>setCompanionExpanded(v=>!v)}>{companionExpanded?"Minimize":"Expand"}</button></div>{(companionExpanded||guide)&&<div className="klin-companion-dock-fit"><CompanionDock guide={guide} mood={chatMood} reaction={chatReaction}/></div>}</div>}
 <OfflineSupport/>
 <SectionAdBanner pathname={pathname}/>
 <div className="klin-clean-content"><PreviewTermsGate>{children}</PreviewTermsGate></div>
 </div>
 </div>
}
