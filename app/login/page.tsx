import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";
import {safeLoginReturn} from "@/lib/auth-return";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const params = await searchParams;
  return <AuthForm mode="login" initialError={params.error} returnTo={safeLoginReturn(params.next)} />;
}
