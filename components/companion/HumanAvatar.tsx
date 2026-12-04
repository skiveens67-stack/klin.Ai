"use client";
import CompanionMesh from "./CompanionMesh";
import type {Wardrobe} from "@/lib/avatar-wardrobe";
export type Appearance={skin:string;hair:string;outfit:string;style:"short"|"long"|"curly"};
export const DEFAULT_APPEARANCE:Appearance={skin:"#d9a078",hair:"#211b26",outfit:"#397cc6",style:"short"};
export function HumanAvatar({appearance=DEFAULT_APPEARANCE,action=false,wardrobe={},motion="idle"}:{appearance?:Appearance;action?:boolean;wardrobe?:Wardrobe;motion?:"idle"|"walk"|"run"|"jump"|"wave"|"dance"|"sit"}){
 return <CompanionMesh kind="human" appearance={appearance} wardrobe={wardrobe} motion={motion} action={action}/>;
}
