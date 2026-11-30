import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export async function POST(){return NextResponse.json({error:"Use the updated Creative Studio image generator."},{status:410,headers:{"Cache-Control":"no-store"}})}
