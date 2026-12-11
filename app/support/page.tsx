import SupportContactForm from "@/components/support/SupportContactForm";
import {contactType} from "@/lib/klin-contact-form";
export const dynamic="force-dynamic";
export default async function SupportPage({searchParams}:{searchParams:Promise<{type?:string;from?:string}>}){
 const params=await searchParams;const from=params.from==="app"?"/chat":params.from==="signup"?"/signup":"/login";
 return <SupportContactForm initialType={contactType(params.type)} backHref={from}/>;
}
