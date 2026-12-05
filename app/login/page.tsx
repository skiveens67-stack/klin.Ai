import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const params = await searchParams;
  return <AuthForm mode="login" initialError={params.error} returnTo={params.next === "/admin/qa" || params.next === "/agreement" ? params.next : undefined} />;
}
