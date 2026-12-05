import {notFound} from "next/navigation";
import {qaOwner} from "@/lib/klin-qa-owner";
import QAOwnerPanel from "@/components/testing/QAOwnerPanel";
export const dynamic="force-dynamic";
export default async function Page(){if(!await qaOwner())notFound();return <QAOwnerPanel/>;}
