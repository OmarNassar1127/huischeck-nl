import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in — huischeck" };

export default async function LoginPage() {
  // Already signed in → no reason to show the form.
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <LoginForm />
    </div>
  );
}
