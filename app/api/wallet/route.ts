import {refreshPlanGems} from "@/lib/klin-plan-gems";
import { NextResponse } from "next/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const admin=createSupabaseAdminClient();
    const {error:grantError}=await refreshPlanGems(user);
    if(grantError)return NextResponse.json({error:"Unable to refresh free plan credits."},{status:503});
    const [{ data: wallet, error: walletError }, { data: transactions, error: txError }] = await Promise.all([
      supabase.from("wallets").select("balance_gems,purchased_gems,subscription_gems,currency,updated_at").eq("user_id", user.id).maybeSingle(),
      supabase.from("wallet_transactions").select("id,delta_gems,balance_after,transaction_type,wallet_bucket,status,description,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(25),
    ]);
    if (walletError || txError) return NextResponse.json({ error: "Unable to load wallet." }, { status: 500 });

    const {data:chat,error:chatError}=await admin.from("klin_chat_credit_accounts").select("tenths").eq("user_id",user.id).maybeSingle();
    if(chatError)return NextResponse.json({error:"Unable to load chat credits."},{status:503});
    return NextResponse.json({ wallet: {...(wallet ?? {balance_gems:0,currency:"GEMS"}),chat_credit_tenths:chat?.tenths??0}, transactions: transactions ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Wallet service unavailable." }, { status: 503 });
  }
}
