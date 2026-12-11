import Link from "next/link";
import {notFound} from "next/navigation";
import {qaOwner} from "@/lib/klin-qa-owner";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {labEnabled,expectedModel} from "@/lib/klin-lab-relay";
import {portalOrigin} from "@/lib/klin-lab-pairing";
import BrainLab from "@/components/testing/BrainLab";
import {brainMemoryPreviewEnabled,brainMemoryQaOnly} from "@/lib/klin-lab-memory";
export const dynamic="force-dynamic";
export default async function Page(){
 if(!labEnabled())notFound();
 await requireAuthenticatedUser();
 if(!await qaOwner())notFound();
 return <main style={{maxWidth:760,margin:"2rem auto",padding:"1rem"}}>
 <h1>Independent Klin brain</h1>
 <p>Qwen3-4B · Q4_K_M · {expectedModel.parameters.toLocaleString("en-US")} parameters</p>
 <p>The CPU normalization pass updated 2,560 weights over 406 target tokens in 48.24 seconds.</p>
 <details><summary>Checkpoint and evaluation</summary><p style={{overflowWrap:"anywhere"}}>SHA-256 {expectedModel.checkpoint}</p>
 <p>Easy passed six core probes. Both base and tuned weights scored 143/204 (70.1%) under the earlier V7 policy. Medium requires a current-policy pass of at least 95%. Hard is locked.</p></details>
 <BrainLab checkpoint={expectedModel.checkpoint} portal={portalOrigin(process.env.KLIN_LAB_PORTAL)} savedMemoryAvailable={brainMemoryPreviewEnabled()}/>
 {!brainMemoryQaOnly()&&<p><Link href="/chat" target="_blank" rel="noopener noreferrer">Compare with regular Klin</Link> · <Link href="/bug-reports">Report a problem</Link></p>}
 </main>;
}
