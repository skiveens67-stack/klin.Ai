import {Gem,ImagePlus,Folder,Gamepad2,House,LayoutGrid,ShieldCheck,Globe,Settings,Wallet,Users,MessageCircle,Clapperboard,Store,Bell,Bot,Code2,HelpCircle,FileText,BriefcaseBusiness,CalendarDays,UserRound,Plug,BookOpen,MonitorSmartphone,LockKeyhole,Heart,History,Hammer} from "lucide-react";
import type {LucideIcon} from "lucide-react";

// One native, theme-aware icon system. No image tiles or sprite backgrounds.
const icons:Record<string,LucideIcon>={
 "/chat":MessageCircle,"/chat-history":History,"/work":LayoutGrid,"/builder":Hammer,
 "/projects":Folder,"/creative-studio":ImagePlus,"/art-library":ImagePlus,"/files":FileText,
 "/games":Gamepad2,"/family":House,"/rewards":Gem,"/wallet":Wallet,"/plans":Wallet,
 "/tv":Clapperboard,"/shorts":Clapperboard,"/ads":Clapperboard,
 "/shop":Store,"/marketplace":Store,"/social":Users,"/creator-groups":Users,
 "/trusted-contacts":Users,"/avatar-shop":UserRound,"/account":UserRound,
 "/learning":BookOpen,"/gives-back":Heart,"/notifications":Bell,
 "/settings":Settings,"/support":HelpCircle,"/appeals":HelpCircle,
 "/business":BriefcaseBusiness,"/workforce":BriefcaseBusiness,"/meetings":CalendarDays,
 "/domains":Globe,"/agents":Bot,"/agents/modules":Bot,"/developer":Code2,
 "/integrations":Plug,"/chat-plugins":Plug,"/devices":MonitorSmartphone,
 "/legal":ShieldCheck,"/checkins":ShieldCheck,"/vault":LockKeyhole
};
export default function KlinFeatureIcon({href,fallback:Fallback,size=48}:{href:string;fallback:LucideIcon;size?:number}){
 const Icon=icons[href.split("?")[0]]??Fallback;
 return <span aria-hidden="true" className="klin-native-feature-icon" style={{width:size,height:size}}><Icon size={Math.round(size*.68)} strokeWidth={1.75}/></span>;
}
