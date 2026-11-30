"use client";
import {useEffect,useState} from "react";
import type {ReactNode} from "react";
import type {LucideIcon} from "lucide-react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import AccountAvatar from "@/components/account/AccountAvatar";
import OfflineSupport from "@/components/offline/OfflineSupport";
import {Menu,X,SquarePen,History,MessageCircle,BriefcaseBusiness,Settings,UserRound,WalletCards,Bell,HelpCircle,LogOut,Store,Tv,Users,Hammer,Search} from "lucide-react";
type Item={label:string;href:string;icon:LucideIcon};
const items:Item[]=[
 {label:"Chat",href:"/chat",icon:MessageCircle},{label:"Work",href:"/work",icon:BriefcaseBusiness},{label:"Shop",href:"/shop",icon:Store},{label:"Build a business",href:"/builder?type=business",icon:Hammer},{label:"Klin TV",href:"/tv",icon:Tv},{label:"Klin Social",href:"/social",icon:Users},{label:"Find a job",href:"/workforce?tab=find",icon:Search},{label:"Find employees",href:"/workforce?tab=hire",icon:Users},{label:"Account",href:"/account",icon:UserRound},{label:"Wallet & payment plans",href:"/wallet",icon:WalletCards},{label:"Notifications",href:"/notifications",icon:Bell},{label:"Settings",href:"/settings",icon:Settings}];
export default function AppShell({userEmail,children}:{userEmail:string;children:ReactNode}){
 const pathname=usePathname();
 const [open,setOpen]=useState(false),[signingOut,setSigningOut]=useState(false),[error,setError]=useState(""),[name,setName]=useState("");
 const chat=pathname==="/chat"||pathname.startsWith("/chat/");
 useEffect(()=>{setOpen(false)},[pathname]);
 useEffect(()=>{let active=true;fetch("/api/account/profile",{credentials:"same-origin",cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(active&&d?.profile?.username)setName(d.profile.username)}).catch(()=>{});return()=>{active=false}},[]);
 useEffect(()=>{if(!open)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false)};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[open]);
 async function signOut(){setSigningOut(true);setError("");try{const r=await fetch("/api/auth/logout",{method:"POST",credentials:"same-origin"});if(!r.ok)throw new Error("Sign out failed.");window.location.assign("/login")}catch(e){setError(e instanceof Error?e.message:"Sign out failed.");setSigningOut(false)}}
 function chatAction(action:string){setOpen(false);window.dispatchEvent(new Event("klin:chat:"+action))}
 return <div className={"klin-clean-shell"+(chat?" klin-clean-chat-shell":"")}>
 {open&&<button className="klin-clean-scrim" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
 {open&&<aside className="klin-clean-drawer" aria-label="Klin navigation">
 <div className="klin-clean-brand"><Link href="/chat" aria-label="Klin home"><img src="/klin-logo.svg" alt="Klin"/></Link><button className="klin-clean-icon" onClick={()=>setOpen(false)} aria-label="Close menu"><X size={20}/></button></div>
 <nav className="klin-clean-nav">{items.map(({label,href,icon:Icon})=><Link key={href} href={href} onClick={()=>setOpen(false)} aria-current={pathname===href?"page":undefined}><Icon size={19}/><span>{label}</span></Link>)}
 {chat&&<button onClick={()=>chatAction("history")}><History size={19}/><span>Chat history</span></button>}
 <a href="mailto:support@klin.help"><HelpCircle size={19}/><span>Help &amp; feedback</span></a></nav>
 <div className="klin-clean-account"><Link href="/settings" onClick={()=>setOpen(false)}><span className="klin-clean-avatar"><AccountAvatar fallback={name||userEmail||"K"}/></span><span className="klin-clean-account-name">{name?"@"+name:userEmail||"Your account"}<small>Manage profile</small></span></Link><button className="klin-clean-icon" disabled={signingOut} onClick={()=>void signOut()} aria-label="Sign out"><LogOut size={18}/></button></div>{error&&<p role="alert">{error}</p>}
 </aside>}
 <div className="klin-clean-column">
 <header className="klin-clean-header">
 <button className="klin-clean-icon" aria-label="Open navigation" onClick={()=>setOpen(true)}><Menu size={22}/></button>
 <nav className="klin-clean-switch" aria-label="Workspace mode"><Link href="/chat" className={chat?"active":""} aria-current={chat?"page":undefined}>Chat</Link><Link href="/work" className={!chat?"active":""} aria-current={!chat?"page":undefined}>Work</Link></nav>
 {chat?<button className="klin-clean-icon" onClick={()=>chatAction("new")} aria-label="New chat"><SquarePen size={20}/></button>:<Link className="klin-clean-icon" href="/settings" aria-label="Profile settings"><span className="klin-clean-avatar"><AccountAvatar fallback={name||userEmail||"K"}/></span></Link>}
 </header>
 <OfflineSupport/>
 <div className="klin-clean-content">{children}</div>
 </div>
 </div>
}
