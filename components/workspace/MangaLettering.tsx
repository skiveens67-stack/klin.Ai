import type {MangaLine} from "@/lib/manga-voice";
import styles from "./MangaLettering.module.css";
const NAMES:Record<string,[string,string]>={narrator:["語り","Narrator"],kaito:["カイト","Kaito"],sora:["ソラ","Sora"],ren:["レン","Ren"],mother:["母","Mother"],yuko:["ユウコ","Yuko"],blue:["青の悪魔","Blue Demon"],tokuko:["トクコ","Red Demon"],customer:["客","Customer"],bystander:["通行人","Bystander"]};
export default function MangaLettering({lines,language,activeLine=null}:{lines:readonly MangaLine[];language:"ja"|"en-US";activeLine?:number|null}){
 return <div className={styles.strip} lang={language} aria-label={language==="ja"?"セリフ":"Dialogue"}>{lines.length?lines.map((line,i)=><figure key={i} className={styles.entry} data-active={activeLine===i} aria-current={activeLine===i?true:undefined}><figcaption>{NAMES[line.speaker]?.[language==="ja"?0:1]??line.speaker}</figcaption><blockquote className={styles.bubble} data-mood={line.mood} data-narration={line.speaker==="narrator"}>{line.text}</blockquote></figure>):<p className={styles.silent}>……</p>}</div>;
}
