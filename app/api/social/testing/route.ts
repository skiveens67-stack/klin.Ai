import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasTrustedOrigin, readLimitedJson } from "@/lib/request-security";
export const dynamic="force-dynamic";
const fields="id,owner_user_id,project_id,title,project_type,preview_url,description,review_status,withdrawn,creator_decision,created_at";
const uuid=(x:unknown): x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function safeLink(x:unknown){if(typeof x!=="string"||x.length>2048)return null;try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&u.hostname.includes(".")&&!u.hostname.endsWith(".local")?u.href:null;}catch{return null;}}
export async function GET(){
 try{const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return NextResponse.json({error:"Sign in required."},{status:401});
 const {data:submissions,error:se}=await db.from("klin_test_submissions").select(fields).order("created_at",{ascending:false}).limit(100);
 const ids=(submissions??[]).map(s=>s.id);
 const result=ids.length?await db.from("klin_test_reviews").select("id,submission_id,reviewer_user_id,rating,feedback,created_at").in("submission_id",ids).order("created_at",{ascending:false}).limit(300):{data:[],error:null};
 if(se||result.error)return NextResponse.json({error:"Testing feed could not load."},{status:503});
 return NextResponse.json({viewer:user.id,submissions:submissions??[],reviews:result.data??[]},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Testing feed unavailable."},{status:503});}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return NextResponse.json({error:"Untrusted request origin."},{status:403});
 try{const parsed=await readLimitedJson(request,8192);if(!parsed.ok)return NextResponse.json({error:parsed.error},{status:parsed.status});const input=parsed.value as Record<string,unknown>|null;
 if(!input||typeof input!=="object"||Array.isArray(input))return NextResponse.json({error:"Invalid request."},{status:400});
 const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return NextResponse.json({error:"Sign in required."},{status:401});
 if(input.action==="submit"){
 const url=safeLink(input.preview_url);const desc=typeof input.description==="string"?input.description.trim():"";
 if(!uuid(input.project_id)||!url||desc.length>2000)return NextResponse.json({error:"Choose your project, an HTTPS preview link and a description under 2,000 characters."},{status:400});
 const {data:project}=await db.from("creator_projects").select("id,title,project_type").eq("id",input.project_id).eq("owner_user_id",user.id).maybeSingle();
 if(!project)return NextResponse.json({error:"Owned project not found."},{status:404});
 const {error:write}=await db.from("klin_test_submissions").insert({owner_user_id:user.id,project_id:project.id,title:project.title,project_type:project.project_type,preview_url:url,description:desc});
 if(write)return NextResponse.json({error:"Unable to submit project."},{status:400});
 return NextResponse.json({message:"Testing submission saved for moderation. It is not public yet."},{status:201});
 }
 if(!uuid(input.submission_id))return NextResponse.json({error:"Select a submission."},{status:400});
 if(input.action==="rate"){
 const rating=input.rating;const feedback=typeof input.feedback==="string"?input.feedback.trim():"";
 if(typeof rating!=="number"||!Number.isInteger(rating)||rating<1||rating>5||!feedback||feedback.length>2000)return NextResponse.json({error:"Choose 1–5 stars and write feedback (1–2,000 characters)."},{status:400});
 const {error:write}=await db.from("klin_test_reviews").insert({submission_id:input.submission_id,reviewer_user_id:user.id,rating,feedback});
 if(write)return NextResponse.json({error:write.code==="23505"?"You have already reviewed this project.":"This project is not open for your review."},{status:409});
 return NextResponse.json({message:"Your review was saved and is visible to the creator."},{status:201});
 }
 if(input.action==="decide"){
 const decision=input.decision;
 if(decision!=="revise"&&decision!=="request_publish"&&decision!=="undecided")return NextResponse.json({error:"Invalid creator decision."},{status:400});
 const {data,error:write}=await db.from("klin_test_submissions").update({creator_decision:decision}).eq("id",input.submission_id).eq("owner_user_id",user.id).select("id").maybeSingle();
 if(write||!data)return NextResponse.json({error:"Your submission was not found."},{status:404});
 return NextResponse.json({message:decision==="request_publish"?"Publishing preference recorded. Final publication still requires the existing approval workflow.":"Your decision was saved."});
 }
 if(input.action==="withdraw"){
 const {data,error:write}=await db.from("klin_test_submissions").update({withdrawn:true}).eq("id",input.submission_id).eq("owner_user_id",user.id).select("id").maybeSingle();
 if(write||!data)return NextResponse.json({error:"Your submission was not found."},{status:404});return NextResponse.json({message:"Testing submission withdrawn."});
 }
 return NextResponse.json({error:"Unknown action."},{status:400});
 }catch{return NextResponse.json({error:"Testing request failed."},{status:503});}
}
