import KlinGem from "@/components/ui/KlinGem";
import {refreshPlanGems} from "@/lib/klin-plan-gems";
import Link from "next/link";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import AppShell from "@/components/layout/AppShell";
import BillingPortalButton from "@/components/billing/BillingPortalButton";
import PaddleGemStore from "@/components/billing/PaddleGemStore";
import WorkspaceModule from "@/components/workspace/WorkspaceModule";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function WalletPage() {
  const user = await requireAuthenticatedUser();
  const db=createSupabaseAdminClient();
  const {error:grantError}=await refreshPlanGems(user);
  const [{data:wallet},{data:credit}]=await Promise.all([db.from("wallets").select("balance_gems").eq("user_id",user.id).maybeSingle(),db.from("klin_chat_credit_accounts").select("tenths").eq("user_id",user.id).maybeSingle()]);
  const chatCredit=Number(credit?.tenths??0)/10;
  return (
    <AppShell userEmail={user.email ?? ""}>
      <div className="wallet-page-content">
        <nav className="klin-clean-billing-tabs" aria-label="Billing"><Link href="/wallet" aria-current="page">Wallet</Link><Link href="/plans">Payment plans</Link></nav>
        <section className="klin-guide-panel"><h2><KlinGem size={28}/> Chat credits</h2><Link href="/rewards" className="klin-guide-secondary">Earn Gems · Daily quests</Link><p>Free plan: 150 one-time welcome Gems, then 50 every seven days. Each plan welcome award is limited to one per eligible account and browser. Due weekly credits are added when you open your wallet or use chat.</p>{grantError&&<p role="alert">Could not refresh free plan credits. Please try again.</p>}<p>Every answered message uses 0.7 Gems. Ten messages use exactly 7 Gems.</p><p><KlinGem size={20}/> Wallet Gems: {Number(wallet?.balance_gems??0)} · Preallocated chat credit: {chatCredit.toFixed(1)} Gems</p><p>Available for chat: {(Number(wallet?.balance_gems??0)+chatCredit).toFixed(1)} Gems</p><p>Fractional chat credit is reserved for messages, not store purchases.</p></section>
        <PaddleGemStore clientToken={process.env.next_public_paddle_client_token ?? ""} userEmail={user.email ?? ""} />
        <BillingPortalButton />
        <WorkspaceModule module="wallet" />
      </div>
    </AppShell>
  );
}
