import {librarySvg} from "@/lib/klin-art-library";
export const dynamic="force-static";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;const art=librarySvg(id);
 if(!art)return new Response("Not found",{status:404});
 return new Response(art,{headers:{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"public, max-age=86400","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'","X-Content-Type-Options":"nosniff"}});
}
