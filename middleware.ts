import {earlyAccessPolicy,earlyAccessDecision} from "./lib/klin-early-access.mjs";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { brainMemoryQaOnly } from "./lib/klin-lab-memory";

const memoryQaRoutes = new Set(["/login", "/api/auth/logout", "/testing/brain", "/settings/memory", "/api/health", "/api/brain/memory", "/api/brain/lab", "/api/brain/lab/worker"]);

export async function middleware(request: NextRequest) {
  // These routes are stateless: health has no account data; developer API authenticates its own API key.
  const earlyAccess=process.env.VERCEL_ENV==="preview"&&process.env.KLIN_EARLY_ACCESS_ENABLED==="true";
  const path=request.nextUrl.pathname;
  const reject=(status:number)=>new NextResponse("Private test access is unavailable.",{status,headers:{"Cache-Control":"private, no-store"}});
  if(brainMemoryQaOnly()){
    if(path==="/")return NextResponse.redirect(new URL("/testing/brain",request.url));
    if(!memoryQaRoutes.has(path))return reject(404);
  }
  if(!earlyAccess&&(path==="/api/health"||path==="/api/v1/chat/completions"))return NextResponse.next();
  const policy=earlyAccess?earlyAccessPolicy(process.env):null;
  if(policy&&(!policy.valid||!policy.open))return reject(403);
  // Pre-provisioned testers sign in with their existing accounts. No public signup or developer API.
  if(earlyAccess&&(path==="/signup"||path==="/api/auth/signup"||path==="/api/v1/chat/completions"))return reject(403);
  const authEntry=earlyAccess&&(request.method==="GET"||request.method==="HEAD")&&(path==="/login"||path==="/auth/callback");
  const existingDevice=request.cookies.get("klin_bonus_device")?.value;
  const needsDevice=!existingDevice||!/^[a-f0-9]{64}$/.test(existingDevice);
  const device=needsDevice?Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join(""):existingDevice!;
  if(needsDevice)request.cookies.set("klin_bonus_device",device);
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Allow the sign-in page and public health endpoints to render an actionable
  // configuration message when environment variables have not been provisioned.
  if (!url || !anonKey) return earlyAccess?reject(503):response;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Refresh and validate the auth token before downstream server components run.
  const {data:{user},error}=await supabase.auth.getUser();
  if(policy&&!authEntry){
    const decision=earlyAccessDecision(policy,error?null:user);
    if(decision!=="allowed"){
      if(decision==="login"&&!path.startsWith("/api/")&&request.method==="GET"){
        const redirect=NextResponse.redirect(new URL("/login",request.url));
        redirect.headers.set("Cache-Control","private, no-store");
        for(const cookie of response.cookies.getAll())redirect.cookies.set(cookie);
        return redirect;
      }
      return reject(403);
    }
  }
  if(earlyAccess)response.headers.set("Cache-Control","private, no-store");
  if(needsDevice)response.cookies.set("klin_bonus_device",device,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:60*60*24*365*2});
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
