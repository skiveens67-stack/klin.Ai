"use client";
import type {ReactNode} from "react";
import styles from "./MangaPageTurn.module.css";
export type PageTurnDirection="forward"|"backward"|null;
export default function MangaPageTurn({pageKey,direction,children}:{pageKey:string;direction:PageTurnDirection;children:ReactNode}){
 return <div className={styles.book}><div key={pageKey} className={styles.sheet+" "+(direction==="forward"?styles.forward:direction==="backward"?styles.backward:"")}>{children}</div></div>;
}
