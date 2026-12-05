import {VIDEO_SHORTCUTS} from "@/lib/video-shortcuts";
export default function VideoShortcuts({compact=false}:{compact?:boolean}){
 return <details style={{maxWidth:"100%",minWidth:0,padding:compact?8:12,border:"1px solid #385875",borderRadius:12,margin:"8px 0",color:"inherit"}}>
 <summary style={{cursor:"pointer",fontWeight:600}}>External video tools ({VIDEO_SHORTCUTS.length})</summary>
 <p style={{fontSize:12}}>Optional third-party websites. Each has its own age rules, account, credits, pricing, and usage rights. Nothing is automatically generated, purchased, or transferred.</p>
 <div style={{display:"grid",gridTemplateColumns:compact?"1fr":"repeat(auto-fit,minmax(145px,1fr))",gap:8}}>
 {VIDEO_SHORTCUTS.map(tool=><a key={tool.id} href={tool.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" style={{display:"block",border:"1px solid #456588",borderRadius:10,padding:10,color:"inherit",textDecoration:"none",overflowWrap:"anywhere"}}><strong>{tool.name} ↗</strong><span style={{display:"block",fontSize:12,marginTop:3}}>{tool.description}</span></a>)}
 </div>
 <p style={{fontSize:12}}>Save permitted results from the external service, then use Klin&apos;s existing upload tools. Check commercial-use rights before using a result in an advertisement.</p>
 <p style={{fontSize:12}}>Cantina is restricted to adults 18+ and personal use unless commercial permission is granted; it is not included in the general-access menu. Sora is discontinued.</p>
 </details>;
}
