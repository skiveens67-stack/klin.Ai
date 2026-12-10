"use client";
import {useState} from "react";
import Link from "next/link";
import KlinFeatureIcon from "@/components/home/KlinFeatureIcon";
import {Hammer,FolderKanban,FlaskConical,Palette,Store,Tv,Users,BriefcaseBusiness,Globe2,CalendarDays,Search,ArrowRight,Bot,Blocks,ShieldCheck,Settings,BookOpen,WalletCards,CreditCard,Radio,Cpu,ClipboardCheck,LockKeyhole,Gamepad2,Heart,HelpCircle,ChevronDown,FileText,Bell} from "lucide-react";
const groups=[
 {name:"Create",items:[
 {name:"Make something",href:"/builder",icon:Hammer,desc:"Make a website, app or game."},
 {name:"Make pictures and videos",href:"/creative-studio",icon:Palette,desc:"Bring your ideas to life."},
 {name:"My projects",href:"/projects",icon:FolderKanban,desc:"Keep working on your creations."},
 {name:"My files",href:"/files",icon:FileText,desc:"Find your uploaded files."},
 {name:"Saved pictures",href:"/art-library",icon:Palette,desc:"Browse saved artwork."},
 {name:"Test my project",href:"/testing",icon:FlaskConical,desc:"Check that your creation works."}]},
 {name:"Play and explore",items:[
 {name:"Games",href:"/games",icon:Gamepad2,desc:"Explore games."},
 {name:"Klin TV",href:"/tv",icon:Tv,desc:"Watch shows."},
 {name:"Short videos",href:"/shorts",icon:Tv,desc:"Watch and create short videos."},
 {name:"Klin Social",href:"/social",icon:Users,desc:"Explore community creations."},
 {name:"Shop",href:"/shop",icon:Store,desc:"Browse creator products."},
 {name:"Avatar shop",href:"/avatar-shop",icon:Palette,desc:"Customize your character."},
 {name:"Learn",href:"/learning",icon:BookOpen,desc:"Keep track of learning."}]},
 {name:"Family and friends",items:[
 {name:"Family Hub",href:"/family",icon:Heart,desc:"Your family space."},
 {name:"Creator Group",href:"/creator-groups",icon:Users,desc:"Create with your team."},
 {name:"Klin Gives Back",href:"/gives-back",icon:Heart,desc:"Learn about giving and charity voting."},
 {name:"Notifications",href:"/notifications",icon:Bell,desc:"See your updates."}]},
 {name:"My account",items:[
 {name:"Earn Gems",href:"/rewards",icon:WalletCards,desc:"See available rewards."},
 {name:"My Gems",href:"/wallet",icon:WalletCards,desc:"Check your balance."},
 {name:"Memberships",href:"/plans",icon:CreditCard,desc:"Compare plans and prices."},
 {name:"Account",href:"/account",icon:Settings,desc:"Manage your account and privacy."},
 {name:"Settings",href:"/settings",icon:Settings,desc:"Change your preferences."},
 {name:"Get help",href:"/support",icon:HelpCircle,desc:"Ask for help."},
 {name:"Appeal a decision",href:"/appeals",icon:HelpCircle,desc:"Ask for another review."}]},
 {name:"Business tools",items:[
 {name:"Build a business",href:"/builder?type=business",icon:BriefcaseBusiness,desc:"Start a business plan."},
 {name:"Business Exchange",href:"/business",icon:BriefcaseBusiness,desc:"Explore business services."},
 {name:"Sell products",href:"/marketplace",icon:Store,desc:"Manage your listings."},
 {name:"Website names and email",href:"/domains",icon:Globe2,desc:"Find a domain or connect email."},
 {name:"Meetings",href:"/meetings",icon:CalendarDays,desc:"Organize meetings."},
 {name:"Find a job",href:"/workforce?tab=find",icon:Search,desc:"Browse jobs."},
 {name:"Find employees",href:"/workforce?tab=hire",icon:Users,desc:"Hire for your business."},
 {name:"Make ads",href:"/ads",icon:Tv,desc:"Create and manage promotions."}]},
 {name:"Advanced tools",items:[
 {name:"AI workers",href:"/agents",icon:Bot,desc:"Manage agent capacity."},
 {name:"Specialized AI tools",href:"/agents/modules",icon:Blocks,desc:"Explore specialized modules."},
 {name:"Connected services",href:"/integrations",icon:Blocks,desc:"Manage integrations."},
 {name:"Developer API keys",href:"/developer",icon:LockKeyhole,desc:"Connect applications to Klin."},
 {name:"Chat plugins",href:"/chat-plugins",icon:Blocks,desc:"Manage chat connections."}]},
 {name:"Privacy and safety",items:[
 {name:"Devices",href:"/devices",icon:Cpu,desc:"Manage connected devices."},
 {name:"Communication rules",href:"/communications",icon:Radio,desc:"Choose who can communicate."},
 {name:"Safety check-ins",href:"/checkins",icon:ClipboardCheck,desc:"Set check-in preferences."},
 {name:"Trusted contacts",href:"/trusted-contacts",icon:Users,desc:"Manage trusted contacts."},
 {name:"Private vault",href:"/vault",icon:LockKeyhole,desc:"Access your vault."},
 {name:"Safety and terms",href:"/legal",icon:ShieldCheck,desc:"Read important rules."}]}
];
const quickPaths=["/builder","/creative-studio","/projects","/games","/family","/rewards"];
export default function CleanWork(){
 const [query,setQuery]=useState("");const search=query.trim().toLowerCase();
 const quick=quickPaths.map(href=>groups.flatMap(g=>g.items).find(i=>i.href===href)!);
 const visible=groups.map(g=>({...g,items:g.items.filter(i=>!search||(i.name+" "+i.desc+" "+g.name).toLowerCase().includes(search))})).filter(g=>g.items.length);
 function tool({name,href,icon:Icon,desc}:typeof quick[number]){return <Link className="klin-simple-tool" href={href} key={href}><KlinFeatureIcon href={href} fallback={Icon}/><span><strong>{name}</strong><small>{desc}</small></span><ArrowRight size={18} aria-hidden="true"/></Link>}
 return <main className="klin-clean-work klin-simple-work"><div className="klin-clean-work-heading"><h1>What do you want to do?</h1><p>Make something, play, or explore Klin.</p></div><label className="klin-clean-search"><Search size={20} aria-hidden="true"/><input aria-label="Find a tool" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find something…"/></label>
 {!search&&<section className="klin-simple-main" aria-label="Popular tools"><h2>Start here</h2><div className="klin-simple-grid">{quick.map(tool)}</div></section>}
 <section className="klin-simple-more" aria-label={search?"Search results":"More tools"}><h2>{search?"Search results":"More things to do"}</h2>{!visible.length&&<p>No matches. Try a different word.</p>}{visible.map(g=>search?<section key={g.name}><h3>{g.name}</h3><div className="klin-simple-grid">{g.items.map(tool)}</div></section>:<details key={g.name}><summary>{g.name}<ChevronDown size={20} aria-hidden="true"/></summary><div className="klin-simple-grid">{g.items.map(tool)}</div></details>)}</section>
 <p className="klin-simple-help">Need help finding something? <Link href="/support">Get help</Link>.</p></main>
}
