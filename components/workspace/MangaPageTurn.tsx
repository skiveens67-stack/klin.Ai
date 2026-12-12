"use client";
import type {ReactNode} from "react";
import styles from "./MangaPageTurn.module.css";
export type PageTurnDirection="forward"|"backward"|null;
export default function MangaPageTurn({pageKey,direction,children,zoom=100}:{pageKey:string;direction:PageTurnDirection;children:ReactNode;zoom?:100|125|150}){
 return <div className={styles.book} style={{width:zoom===100?"100%":zoom+"%",maxWidth:580*zoom/100,boxSizing:"border-box"}}><div key={pageKey} className={styles.sheet+" "+(direction==="forward"?styles.forward:direction==="backward"?styles.backward:"")}>{children}</div></div>;
}
