import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  // These routes are stateless: health has no account data; developer API authenticates its own API key.
  if(request.nextUrl.pathname==="/api/health"||request.nextUrl.pathname==="/api/v1/chat/completions")return NextResponse.next();
  const existingDevice=request.cookies.get("klin_bonus_device")?.value;
  const needsDevice=!existingDevice||!/^[a-f0-9]{64}$/.test(existingDevice);
  const device=needsDevice?Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join(""):existingDevice!;
  if(needsDevice)request.cookies.set("klin_bonus_device",device);
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Allow the sign-in page and public health endpoints to render an actionable
  // configuration message when environment variables have not been provisioned.
  if (!url || !anonKey) return response;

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
  await supabase.auth.getUser();
  if(needsDevice)response.cookies.set("klin_bonus_device",device,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:60*60*24*365*2});
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
