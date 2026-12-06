import Link from "next/link";
import {qaOwner} from "@/lib/klin-qa-owner";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import QAOwnerPanel from "@/components/testing/QAOwnerPanel";
export const dynamic="force-dynamic";
export default async function Page(){
 if(await qaOwner())return <QAOwnerPanel canRunCapacity={Boolean(await qaOwner(true))}/>;
 let signedIn=false;
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();signedIn=Boolean(user&&!error);}catch{}
 return <main className="klin-guide-page" style={{maxWidth:660,margin:"auto",padding:24}}><section className="klin-guide-panel"><h1>Private QA workspace</h1><p>{signedIn?"This session is not authorized for this private workspace. Check that you are using the verified owner account and correct preview deployment.":"Sign in with the verified owner account to continue."}</p><Link href="/login?next=%2Fadmin%2Fqa">Sign in</Link><p><Link href="/chat">Return to Klin</Link></p></section></main>;
}
