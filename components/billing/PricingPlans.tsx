"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CreditCard, ShieldCheck, Sparkles } from "lucide-react";
import PaddleSandboxCheckout from "@/components/billing/PaddleSandboxCheckout";
import { INFINITE_PLAN, mediaGrantPolicy } from "@/lib/klin-membership-allowance";

const memberships = [
  { name: "Starter", code: "free", price: "$0", detail: "Core Klin workspace, 150 welcome Gems, then 50 Gems weekly." },
  { name: "Plus", code: "plus", price: "$9.99/mo", detail: "More everyday Klin usage and creative tools." },
  { name: "Pro", code: "pro", price: "$24.99/mo", detail: "Higher usage for power users and creators." },
  { name: "Creator", code: "creator", price: "$19.99/mo", detail: "Creator tools and publishing workflows." },
  { name: "Galaxy", code: "galaxy", price: "$29.99/mo", detail: "Expanded creative and workspace access." },
  { name: "Studio Pro", code: "studio_pro", price: "$49.99/mo", detail: "Professional creation and project workflows." },
  { name: "Family Fortress", code: "family_fortress", price: "$34.99/mo", detail: "Family-focused features and guardian workflows." },
  { name: "Developer", code: "developer", price: "$79.99/mo", detail: "Developer-focused tools and integrations." },
  { name: "Merchant & Enterprise", code: "merchant_enterprise", price: "$79.99/mo", detail: "Merchant tools and business workflows." },
  { name: "Ultimate", code: "ultimate", price: "$149.99/mo", detail: "Highest standard membership tier." },
  { name: "Business", code: "business", price: "From $299/mo", detail: "Business workspaces and team operations." },
] as const;

// Enterprise remains an internal, contact-assisted plan. It is intentionally
// excluded from the customer-facing membership and hiring comparison sections.
// Klin determines the quote after reviewing the organization's requirements.
const enterprisePlan = {
  code: "enterprise",
  features: ["Organization-wide business workflows", "Up to 100 job listings and 500 employees", "Promoted job ads and custom terms"],
  quoteManagedByKlin: true,
} as const;

const sharedFeatures = [
  "Klinie AI chat and creative assistance",
  "Saved projects and version history",
  "QA Test Lab",
  "Marketplace and Social access",
  "Wallet, credits, and account security",
];

const welcomeGems:Record<string,number>={"plus":300,"pro":600,"creator":450,"galaxy":750,"studio_pro":1200,"family_fortress":850,"developer":1800,"merchant_enterprise":1800,"ultimate":3000,"business":5000,"enterprise":5000,"builder_starter":500,"builder_pro":1000,"builder_business":2500,"klin_v6_ultra":300};
const membershipFeatures: Record<string, string[]> = {
  free: [...sharedFeatures, "150 welcome Gems", "50 Gems every seven days", "1 job listing and 1 employee"],
  plus: [...sharedFeatures, "2 job listings and up to 3 employees", "Expanded everyday workspace usage"],
  pro: [...sharedFeatures, "5 job listings and up to 10 employees", "Higher-capacity project workflows", "Longer builds may require a deposit"],
  creator: [...sharedFeatures, "Creator publishing workflows", "2 job listings and up to 3 employees"],
  galaxy: [...sharedFeatures, "Expanded creative workspace access", "5 job listings and up to 10 employees"],
  studio_pro: [...sharedFeatures, "Professional studio workflows", "10 job listings and up to 20 employees"],
  family_fortress: [...sharedFeatures, "Family Hub and managed family profiles", "Guardian controls and safety check-ins", "Trusted contacts and communication rules", "Secure Vault and device management"],
  developer: [...sharedFeatures, "Developer tools and agent capacity", "Domains and email workspace", "Integration workspace", "10 job listings and up to 25 employees"],
  merchant_enterprise: [...sharedFeatures, "Business Exchange seller workflows", "Buyer, seller, partner, and investor messaging", "15 job listings and up to 50 employees"],
  ultimate: [...sharedFeatures, "Highest standard membership tier", "Standard Klin workspace modules"],
  business: [...sharedFeatures, "Business workspace and team operations", "25 job listings and up to 100 employees", "Promoted job ads"],
  enterprise: [...sharedFeatures, ...enterprisePlan.features],
};

const builderPlans = [
  { name: "Free Builder", code: "free", price: "$0/mo", agents: "4 workers", duration: "30 minutes", discount: "No build discount" },
  { name: "Starter Builder", code: "builder_starter", price: "$29/mo", agents: "10 workers", duration: "24 hours", discount: "Standard build pricing" },
  { name: "Pro Builder", code: "builder_pro", price: "$79/mo", agents: "20 workers", duration: "5 days", discount: "10% build discount" },
  { name: "Business Builder", code: "builder_business", price: "$199/mo", agents: "30+ workers", duration: "7 days", discount: "20% build discount" },
] as const;

export default function PricingPlans() {
  const [compareLeft, setCompareLeft] = useState<string>("free");
  const [compareRight, setCompareRight] = useState<string>("pro");
  const comparisonPlans = [...memberships, { name: INFINITE_PLAN.name, code: INFINITE_PLAN.code, price: "$"+INFINITE_PLAN.price+"/mo (planned)", detail: "Purchase-only planned membership." }];
  const compareCodes=[compareLeft,compareRight];
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [enabledPlanCodes, setEnabledPlanCodes] = useState<string[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/billing/plans", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json() as { enabled_plan_codes?: string[] };
        if (active && response.ok) setEnabledPlanCodes(data.enabled_plan_codes ?? []);
      })
      .catch(() => { if (active) setEnabledPlanCodes([]); })
      .finally(() => { if (active) setLoadingPlans(false); });
    return () => { active = false; };
  }, []);

  async function checkout(code: string) {
    if (code === "free") return;
    setBusy(code);
    setError("");
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ plan_code: code }),
      });
      const data = await response.json() as { checkout_url?: string; error?: string };
      if (!response.ok || !data.checkout_url) throw new Error(data.error || "This plan is not configured for checkout yet.");
      window.location.assign(data.checkout_url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Checkout could not be started.");
      setBusy("");
    }
  }

  const planButton = (code: string) => {
    if (code === "free") return <span className="klin-plan-included">Free · no payment</span>;
    if (code === "enterprise") return <a className="klin-plan-button" href="https://klin.help" target="_blank" rel="noopener noreferrer">Contact support</a>;
    const enabled = enabledPlanCodes.includes(code);
    return <div style={{ display: "grid", gap: "8px" }}>
      <button className="klin-plan-button" type="button" disabled={busy !== "" || loadingPlans || !enabled} onClick={() => void checkout(code)}>
        {busy === code ? "Opening checkout…" : loadingPlans ? "Checking…" : enabled ? "Choose plan with Stripe" : "Stripe setup required"}
      </button>
      <PaddleSandboxCheckout planCode={code} />
    </div>;
  };

  return (
    <main className="klin-plans-page">
      <nav className="klin-clean-billing-tabs" aria-label="Billing"><Link href="/wallet">Wallet</Link><Link href="/plans" aria-current="page">Payment plans</Link></nav>
      <header className="klin-plans-header">
        <div><div className="klin-eyebrow"><span /> KLIN MEMBERSHIPS</div><h1>Plans & Pricing</h1><p>All plan options are listed here. Compare what each plan includes and see which checkouts are currently enabled.</p></div>
        <div className="klin-plans-header-mark"><CreditCard size={27} /></div>
      </header>
      {error && <div className="klin-plan-error" role="alert">{error}</div>}
      <section className="klin-plan-explainer"><ShieldCheck size={19} /><p><strong>Clear payment status.</strong> Prices shown are the current Klin plan prices. Stripe checkout remains separately controlled by its server-side configuration. Paddle is available here only as a sandbox test; a completed sandbox checkout does not activate a membership.</p></section>

      <section className="klin-plans-section" aria-labelledby="klin-compare-title">
        <div className="klin-plans-section-title"><div><h2 id="klin-compare-title">Compare subscriptions</h2><p>Current plan prices and benefits. Proposed creation allowances, carryover and Infinite are not live yet.</p></div></div>
        <div className="klin-plans-grid">{compareCodes.map((code,index)=>{
          const plan=comparisonPlans.find(p=>p.code===code)!;
          const infinite=code===INFINITE_PLAN.code, limits=mediaGrantPolicy(code);
          return <article key={index} className="klin-plan-card">
            <label style={{display:"grid",gap:8}}>Compare plan {index+1}<select value={code} onChange={event=>index===0?setCompareLeft(event.target.value):setCompareRight(event.target.value)}>{comparisonPlans.map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
            <div className="klin-plan-price">{plan.price}</div>
            <ul className="klin-plan-feature-list">
              <li><span>{infinite?"No fixed image count":limits.images+" images per "+(limits.periodDays===7?"week":"day")} (planned)</span></li>
              <li><span>{infinite?"No fixed video count":limits.videos+" videos per "+(limits.periodDays===7?"week":"day")} (planned)</span></li>
              <li><span>{infinite?"No reward or trial access; verified paid purchase required":"Unused finite creation allowance carries forward (planned)"}</span></li>
              <li><span>{infinite?"Unlimited Gems (planned); no starter grant":code==="free"?"150 welcome Gems; 50 weekly Gems":(welcomeGems[code]??0)+" one-time welcome Gems"}</span></li>
              <li><span>Websites, apps and games: proposed Gem-funded builds, subject to available capacity and approved quotes.</span></li>
              <li><span>Finite plans require Gems for metered creations; Infinite will have unlimited nontransferable Gems once implemented.</span></li>
              {infinite?<li><span>Normal safety, capacity and fair-use rules apply. Checkout not available yet.</span></li>:(membershipFeatures[code]??[]).map(feature=><li key={feature}><Check size={14}/><span>{feature}</span></li>)}
            </ul>
          </article>;
        })}</div>
        <article className="klin-plan-card"><strong>Klin Infinite — coming soon</strong><p>Proposed $700/month purchase-only membership with unlimited Gems, messages, memory and creation counts. Not available through rewards, free-week promotions, trials or Gem redemption. External expenses, safety, operating capacity and fair-use rules still apply. No checkout is enabled.</p><p>Finite allowances may be exchanged for noncash Gems once the exchange rate and transaction system are approved. Infinite access cannot be traded for Gems.</p></article>
      </section>
      <section className="klin-plans-section">
        <div className="klin-plans-section-title"><div><span>01 / MEMBERSHIP</span><h2>Choose your Klin membership</h2><p>Monthly access for your main Klin workspace. Welcome Gems are granted once per plan to the first eligible account on a remembered browser. Switching back to a plan cannot reset them.</p></div><span className="klin-plans-count">11 options</span></div>
        <div className="klin-plans-grid">
          {memberships.map(plan => <article className={"klin-plan-card" + (plan.code === "pro" ? " is-featured" : "")} key={plan.code}>
            <div className="klin-plan-card-top"><strong>{plan.name}</strong>{plan.code === "pro" && <span className="klin-plan-recommended">POPULAR</span>}</div>
            <div className="klin-plan-price">{plan.price}</div><p>{plan.detail}</p>
            <div className="klin-plan-status">{plan.code === "free" ? "Free plan · active" : loadingPlans ? "Checking Stripe setup…" : enabledPlanCodes.includes(plan.code) ? "Stripe checkout enabled" : "Stripe checkout not configured"}</div>
            <ul className="klin-plan-feature-list">{plan.code!=="free"&&<li><Check size={14}/><span>{welcomeGems[plan.code]} one-time welcome Gems (eligible live membership)</span></li>}{(membershipFeatures[plan.code] ?? []).map(feature => <li key={feature}><Check size={14} /> <span>{feature}</span></li>)}</ul>
            {planButton(plan.code)}
          </article>)}
        </div>
      </section>

      <section className="klin-plans-section">
        <div className="klin-plans-section-title"><div><span>02 / HIRING & RECRUITMENT</span><h2>Business hiring limits</h2><p>More employees and promoted job ads require a higher business plan.</p></div></div>
        <div className="klin-plans-grid">
          {[
            { name: "Starter", jobs: "1 job", employees: "1 employee", ads: "No promoted ads" },
            { name: "Plus / Creator", jobs: "2 jobs", employees: "3 employees", ads: "No promoted ads" },
            { name: "Pro / Galaxy", jobs: "5 jobs", employees: "10 employees", ads: "No promoted ads" },
            { name: "Studio Pro / Developer", jobs: "10 jobs", employees: "20–25 employees", ads: "No promoted ads" },
            { name: "Merchant & Enterprise", jobs: "15 jobs", employees: "50 employees", ads: "No promoted ads" },
            { name: "Business", jobs: "25 jobs", employees: "100 employees", ads: "Promoted job ads included" },
          ].map(tier => <article className="klin-plan-card" key={tier.name}>
            <div className="klin-plan-card-top"><strong>{tier.name}</strong></div>
            <div className="klin-plan-status">{tier.jobs} · {tier.employees}</div>
            <p>{tier.ads}</p>
          </article>)}
        </div>
      </section>

      <section className="klin-plans-section">
        <div className="klin-plans-section-title"><div><span>03 / BUILD CAPACITY</span><h2>Autonomous Builder plans</h2><p>These plans control build-worker capacity and the maximum build window.</p></div><span className="klin-plans-count">4 options</span></div>
        <div className="klin-plans-grid klin-builder-plans-grid">
          {builderPlans.map(plan => <article className="klin-plan-card" key={plan.code}>
            <div className="klin-plan-card-top"><strong>{plan.name}</strong></div><div className="klin-plan-price">{plan.price}</div>
            <p>{plan.agents} · maximum build window: {plan.duration}</p><div className="klin-plan-status">{plan.discount}</div>
            <ul className="klin-plan-feature-list">
              {plan.code!=="free"&&<li><Check size={14}/><span>{welcomeGems[plan.code]} one-time welcome Gems</span></li>}<li><Check size={14} /> <span>Builder worker capacity shown above</span></li>
              <li><Check size={14} /> <span>Project progress and saved project history</span></li>
              <li><Check size={14} /> <span>{plan.discount}</span></li>
            </ul>
            {planButton(plan.code)}
          </article>)}
        </div>
      </section>

      <section className="klin-plans-section klin-intelligence-plan">
        <div className="klin-plans-section-title"><div><span>04 / INTELLIGENCE</span><h2>Klin V6 Ultra Smart</h2><p>A separate intelligence add-on. Worker capacity remains controlled by your Builder plan.</p></div></div>
        <div className="klin-intelligence-card"><span className="klin-action-icon violet"><Sparkles size={20} /></span><div><strong>V6 Ultra Smart intelligence</strong><p>Its own subscription; 300 one-time welcome Gems for eligible live activation. It does not replace the free V7 Ultra Safe layer.</p></div>{planButton("klin_v6_ultra")}</div>
        <p className="klin-plan-footnote">Klin V7 Ultra Safe is free and always on. It is not a paid upgrade. Image and video creation are Coming Soon and are not active features in any plan.</p>
      </section>

      <section className="klin-plans-section">
        <div className="klin-included-card"><div><Check size={18} /><strong>Included with every plan</strong></div><p>Klin V7 Ultra Safe · V7 Vault · core workspace · access to specialist modules within plan limits. Image and video creation remain marked Coming Soon.</p></div>
      </section>
      <footer className="klin-plans-footer">Build policy: projects that take only a few hours are free. Longer builds on Free through Pro may require a deposit after the time and cost estimate is shown. Plans above Pro waive the build deposit. Builds may take up to 7 days. No recurring build charge should be made without showing the amount and getting the customer approval. No payment is taken by viewing this page.</footer>
    </main>
  );
}
