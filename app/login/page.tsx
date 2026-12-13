import Link from "next/link";
import { OpsSignInOptions } from "@/components/ops-sign-in-options";
import { opsOwner, passkeyEnabled, phoneSignInEnabled, safeOpsNext, usesSupabaseAuth } from "@/lib/ops-auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/mutations";
import { signIn } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const next = safeOpsNext(params.next);
  const supabaseAuth = usesSupabaseAuth();
  const user = supabaseAuth ? (await (await createClient()).auth.getUser()).data.user : null;
  const notOwner = !!user && !opsOwner(user);
  const error = params.error === "invalid"
    ? supabaseAuth ? "Could not sign in with those credentials." : "Incorrect password."
    : params.error === "unavailable" ? "Sign-in is not configured for this deployment." : null;

  return (
    <main className="ait-grid relative flex min-h-screen items-center justify-center px-4">
      <div className="panel relative w-full max-w-md overflow-hidden rounded-3xl px-6 py-7 ring-1 ring-ink/10">
        <div className="mesh" aria-hidden>
          <span />
          <span />
        </div>
        <div className="relative">
          <div className="mb-5 flex items-center gap-3">
            <span className="relative flex size-10 items-center justify-center rounded-xl bg-[linear-gradient(145deg,#0c1a17,#1a3d35)] text-sm font-semibold text-paper">
              A
              <span className="absolute inset-x-1.5 top-1/2 h-0.5 -translate-y-1/2 bg-signal-bright" />
            </span>
            <div>
              <p className="text-[11px] tracking-[0.18em] text-signal uppercase">AI Transformation</p>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Ops Hub</h1>
            </div>
          </div>
          <p className="mb-5 text-sm text-ink-soft">
            {supabaseAuth ? "Sign in with an approved Ops Hub account." : "One shared password for the ops team. The hub stays private."}
          </p>
          {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
          {notOwner && <div className="mb-4 rounded-lg border p-3">
            <p className="text-sm">This account doesn’t have Ops Hub access.</p>
            <form action={signOut}><Button type="submit" variant="outline" className="mt-2 min-h-11">Sign out of this account</Button></form>
          </div>}
          <form action={signIn} className="flex flex-col gap-3">
            <input type="hidden" name="next" value={next} />
            <div className="flex flex-col gap-1.5">
              {supabaseAuth && <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required autoFocus className="h-11 text-base" />
            </div>}
            <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                autoFocus={!supabaseAuth}
                autoComplete="current-password"
                className="h-11 bg-white/70 text-base"
              />
            </div>
            <Button type="submit" className="mt-1 rounded-full bg-ink text-paper hover:bg-ink/90">
              Enter hub
            </Button>
          </form>
          {supabaseAuth && <>
            <p className="mt-3 text-sm">First time here? <Link href="/login/setup" className="inline-block py-2 font-semibold text-primary underline">Set up your account</Link></p>
            <OpsSignInOptions next={next} sms={phoneSignInEnabled()} passkeys={passkeyEnabled()} />
          </>}
        </div>
      </div>
    </main>
  );
}
