// Export only the assistant text supplied by the caller. No remote scripts or services.
export type ExportKind="pdf"|"txt"|"md";
export function exportKind(value:unknown):ExportKind|null{return value==="pdf"||value==="txt"||value==="md"?value:null}
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),10000);}
export function makeTextPdf(text:string):Uint8Array{
 const normalized=text.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,"-").replace(/…/g,"...").replace(/•/g,"-").replace(/\r/g,"").replace(/\t/g,"    ");
 if(/[^\x0A\x20-\x7E\xA0-\xFF]/.test(normalized))throw Error("PDF export supports Latin text for now. Download TXT for the full original text.");
 const lines:string[]=[];
 for(const raw of normalized.split("\n")){
  if(!raw){lines.push("");continue;}
  let rest=raw;
  while(rest.length>88){let cut=rest.lastIndexOf(" ",88);if(cut<35)cut=88;lines.push(rest.slice(0,cut));rest=rest.slice(cut).trimStart();}
  lines.push(rest);
 }
 const pages:string[][]=[];for(let i=0;i<lines.length;i+=46)pages.push(lines.slice(i,i+46));if(!pages.length)pages.push([""]);
 const hex=(s:string)=>Array.from(s,ch=>ch.charCodeAt(0).toString(16).padStart(2,"0")).join("");
 const objects:string[]=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids ["+pages.map((_,i)=>(4+i*2)+" 0 R").join(" ")+"] /Count "+pages.length+" >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
 for(let i=0;i<pages.length;i++){const id=4+i*2;const stream="BT /F1 11 Tf 48 755 Td 15 TL\n"+pages[i].map(line=>"<"+hex(line)+"> Tj T*").join("\n")+"\nET\n";objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents "+(id+1)+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"endstream");}
 let body="%PDF-1.4\n";const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(body.length);body+=(i+1)+" 0 obj\n"+objects[i]+"\nendobj\n";}const xref=body.length;body+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return new TextEncoder().encode(body);
}
export function downloadChatExport(text:string,kind:ExportKind){
 if(kind==="pdf"){const data=makeTextPdf(text);download(new Blob([data.buffer as ArrayBuffer],{type:"application/pdf"}),"klinie-document.pdf");}
 else download(new Blob([text],{type:kind==="md"?"text/markdown;charset=utf-8":"text/plain;charset=utf-8"}),"klinie-document."+kind);
}
