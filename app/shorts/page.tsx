import { notFound } from "next/navigation";
import ShortsPreview from "./ShortsPreview";
export const dynamic = "force-dynamic";
export default function ShortsPage() {
  if (process.env.VERCEL_ENV !== "preview" || process.env.KLIN_SHORTS_PREVIEW_ENABLED !== "true") notFound();
  return <ShortsPreview />;
}
