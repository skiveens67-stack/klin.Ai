"use client";
import {useEffect} from "react";
export default function ErrorPage({error}:{error:Error & {digest?:string}}){useEffect(()=>{console.error("Klin route error",error.digest??"unclassified")},[error]);return <main className="app-state-page"><p role="alert">Sorry, I’m having trouble right now. Try again later.</p></main>}
