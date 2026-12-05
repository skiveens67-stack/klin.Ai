import {KLIN_SOUNDS,soundWav,type KlinSound} from "@/lib/klin-sound-wave";
export async function GET(request:Request,{params}:{params:Promise<{kind:string}>}){
 const {kind}=await params;
 if(!KLIN_SOUNDS.includes(kind as KlinSound))return new Response("Not found",{status:404});
 const bytes=soundWav(kind as KlinSound),size=bytes.byteLength,range=request.headers.get("range");
 const headers:Record<string,string>={"Content-Type":"audio/wav","Cache-Control":"public, max-age=86400","Accept-Ranges":"bytes","X-Content-Type-Options":"nosniff"};
 if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{...headers,"Content-Range":"bytes */"+size}});
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return new Response(null,{status:416,headers:{...headers,"Content-Range":"bytes */"+size}});
 return new Response(bytes.slice(start,end+1),{status:206,headers:{...headers,"Content-Range":"bytes "+start+"-"+end+"/"+size,"Content-Length":String(end-start+1)}});
 }
 return new Response(bytes,{headers:{...headers,"Content-Length":String(size)}});
}
