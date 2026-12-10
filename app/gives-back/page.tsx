import KlinCharityResults from "@/components/workspace/KlinCharityResults";
import KlinCharityVote from "@/components/workspace/KlinCharityVote";
import AppShell from "@/components/layout/AppShell";
import KlinGivingQuotes from "@/components/workspace/KlinGivingQuotes";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function GivesBackPage(){
 const user=await requireAuthenticatedUser();
 return <AppShell userEmail={user.email??""}><main className="klin-guide-page"><header className="klin-guide-hero"><div><h1>Klin Gives Back</h1><p>Help children, homeless shelters and animal shelters.</p></div></header><KlinGivingQuotes mode="charity"/><KlinCharityVote/><KlinCharityResults/><section className="klin-guide-panel"><h2>Annual charity vote</h2><p>December 22–31: 30 verified charities, ten in each category. One vote per verified person each day. One winner per category; the three winners are ranked by vote count.</p><p>20% of annual profits is allocated to the winners and 2% to tree planting. Christmas gifts are planned for the top five per category using the December 24 cutoff.</p><p>Voting opens only after the charity slate and identity service are verified. Donation processing and live rewards are not enabled.</p></section></main></AppShell>
}
