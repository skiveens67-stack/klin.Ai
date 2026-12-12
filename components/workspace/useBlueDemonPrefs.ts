"use client";
import {useEffect,useState} from "react";
import {DEFAULT_READING_PREFS,readPreferences,type ReadingPrefs} from "@/lib/manga-reading-progress";
export function useBlueDemonPrefs(profileKey:string,counts:readonly number[]){
 const key="klin.blue-demon.reader.v1."+profileKey;
 const [saved,setSaved]=useState<ReadingPrefs>(DEFAULT_READING_PREFS),[loaded,setLoaded]=useState<string|null>(null);
 useEffect(()=>{let next=DEFAULT_READING_PREFS;try{const raw=window.localStorage.getItem(key);if(raw)next=readPreferences(JSON.parse(raw),counts);}catch{/* Storage unavailable: use in-memory preferences. */}setSaved(next);setLoaded(key);},[key,counts]);
 useEffect(()=>{if(loaded!==key)return;try{window.localStorage.setItem(key,JSON.stringify(saved));}catch{/* Reading still works without local storage. */}},[key,loaded,saved]);
 return {saved,setSaved,ready:loaded===key};
}
