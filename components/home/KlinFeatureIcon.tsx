import type {LucideIcon} from "lucide-react";
// Generated Klin navy glass art, arranged in four rows of four.
// Keep a recognizable line icon for features without corresponding artwork.
const slots:Record<string,number>={
 "/chat":0,"/agents":1,"/builder":2,"/developer":2,
 "/domains":3,"/tv":4,"/shorts":4,"/ads":4,"/creative-studio":5,"/art-library":5,
 "/social":6,"/creator-groups":6,"/trusted-contacts":6,"/family":7,
 "/shop":8,"/marketplace":8,"/games":9,"/rewards":10,"/notifications":11,
 "/legal":12,"/checkins":12,"/vault":12,"/settings":13,"/wallet":14,"/support":15
};
export default function KlinFeatureIcon({href,fallback:Fallback,size=48}:{href:string;fallback:LucideIcon;size?:number}){
 const slot=slots[href.split("?")[0]];
 if(slot===undefined)return <span aria-hidden="true" className="klin-feature-matched" style={{width:size,height:size}}><Fallback size={Math.round(size*.57)}/></span>;
 return <span aria-hidden="true" className="klin-feature-icon" style={{width:size,height:size,backgroundPositionX:((slot%4)*100/3)+"%",backgroundPositionY:(Math.floor(slot/4)*100/3)+"%"}}/>;
}
