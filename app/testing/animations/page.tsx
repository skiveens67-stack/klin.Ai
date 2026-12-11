import {notFound} from "next/navigation";
import KlinAnimationGallery from "@/components/testing/KlinAnimationGallery";
import {animationGalleryOwner} from "@/lib/klin-qa-owner";

export const dynamic="force-dynamic";

export default async function AnimationTestingPage(){
 if(!await animationGalleryOwner())notFound();
 return <main style={{maxWidth:740,margin:"2rem auto",padding:"0 16px 24px"}}>
  <h1>Klinie animation testing</h1>
  <KlinAnimationGallery/>
 </main>;
}
