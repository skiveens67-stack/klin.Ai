import Link from "next/link";
import PreviewTermsGate from "@/components/legal/PreviewTermsGate";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export default async function AgreementPage(){
 const auth=await createSupabaseServerClient();
 const {data:{user},error}=await auth.auth.getUser();
 if(error||!user)redirect("/login?next=%2Fagreement");
 return <div className="klin-agreement-standalone"><PreviewTermsGate standalone><main className="klin-guide-page" style={{maxWidth:760,overflowY:"auto",maxHeight:"100%"}}><section className="klin-guide-panel"><h1>Agreement accepted</h1><p>Your current signed agreement is saved to your account.</p><Link className="klin-guide-primary" href="/chat">Open Klin chat</Link><Link className="klin-guide-secondary" href="/legal">Read terms and save your signed copy</Link><Link className="klin-guide-secondary" href="/admin/qa">Private QA workspace</Link></section></main></PreviewTermsGate></div>;
}
