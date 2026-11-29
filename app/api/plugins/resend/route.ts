import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
const retired=()=>NextResponse.json({error:"Customer plugins have been removed."},{status:410,headers:{"Cache-Control":"no-store"}});
export const GET=retired;
export const POST=retired;
