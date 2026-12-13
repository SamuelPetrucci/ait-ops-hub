import Link from "next/link";
import { redirect } from "next/navigation";
import { usesSupabaseAuth } from "@/lib/ops-auth";
import { OpsAccountSetup } from "@/components/ops-account-setup";

export const metadata = {
  title: "Set up your Ops Hub account",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default function OpsAccountSetupPage() {
  if (!usesSupabaseAuth()) redirect("/login");
  return <main className="ait-grid flex min-h-screen items-center justify-center px-4 py-8">
    <div className="panel w-full max-w-md space-y-4 rounded-3xl px-5 py-6 ring-1 ring-ink/10 sm:px-7">
      <p className="text-xs font-semibold uppercase tracking-widest text-ink-soft">AI Transformation · Ops Hub</p>
      <h1 className="font-display text-2xl font-semibold">Set up your account</h1>
      <p className="text-sm text-ink-soft">Use your private invitation to choose a password. Only invited, approved accounts can use the hub.</p>
      <OpsAccountSetup />
      <Link href="/login" className="inline-block py-2 text-sm text-primary underline">Back to sign-in</Link>
    </div>
  </main>;
}
