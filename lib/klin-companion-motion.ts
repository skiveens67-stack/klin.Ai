import type {CompanionAction} from "./klin-companion-actions.ts";
export function companionDogMotion(mode:string):string{
 if(mode.startsWith("dog")||mode==="walkdog")return mode;
 const moods:Record<string,string>={joy:"doghappy",proud:"doghappy",laugh:"doghappy",sad:"dogsad",cry:"dogsad",angry:"dogalert",safe:"dogcalm",surprise:"dogsurprise",think:"doglook",sleep:"dogsleep",walk:"dogwalk",run:"dogrun",dance:"dogjump",wave:"dogwave"};
 return Object.hasOwn(moods,mode)?moods[mode]:"idle";
}
export function companionRobotMotion(mode:string):string{
 const modes:Record<string,string>={run:"walk",sleep:"sit",laugh:"joy",cry:"sad",walkdog:"walk",dogwalk:"walk",dogrun:"walk",dogpet:"point",dogfeed:"point",dogplay:"joy",dogfetch:"point",dogroll:"surprise",dogstretch:"wave",dogsleep:"sit"};
 return Object.hasOwn(modes,mode)?modes[mode]:mode.startsWith("dog")?"idle":mode;
}
export function hasLeash(mode:string){return ["walkdog","dogwalk","dogrun"].includes(mode);}
export function companionActionLabel(mode:CompanionAction){const names:Partial<Record<CompanionAction,string>>={walkdog:"Walking the dog",dogwalk:"Dog walking",dogrun:"Dog running",dogroll:"Dog rolling over",dogstretch:"Dog stretching",dogfetch:"Dog fetching a ball",dogpet:"Petting the dog",dogfeed:"Feeding the dog",dogplay:"Playing with the dog",dogsleep:"Dog sleeping",dogbark:"Dog barking",dogsit:"Dog sitting",dogstand:"Dog standing",dogpaw:"Dog giving a paw"};return names[mode]||"Companion animation";}
