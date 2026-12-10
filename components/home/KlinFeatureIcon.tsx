import type {LucideIcon} from "lucide-react";
const slots:Record<string,number>={"/chat":0,"/work":1,"/builder":2,"/creative-studio":3,"/projects":4,"/games":5,"/family":6,"/rewards":7};
export default function KlinFeatureIcon({href,fallback:Fallback,size=48}:{href:string;fallback:LucideIcon;size?:number}){
 const slot=slots[href];
 if(slot===undefined)return <Fallback size={Math.min(size,26)} aria-hidden="true"/>;
 return <span aria-hidden="true" className="klin-feature-icon" style={{width:size,height:size,backgroundPositionX:(slot*100/7)+"%"}}/>;
}
