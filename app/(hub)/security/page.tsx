import { requireOwner } from "@/lib/auth";
import { passkeyEnabled, phoneSignInEnabled, usesSupabaseAuth } from "@/lib/ops-auth";
import { OpsPasskeySettings } from "@/components/ops-passkey-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Sign-in security" };

export default async function SecurityPage() {
  const { user } = await requireOwner();
  return <div className="mx-auto w-full max-w-2xl space-y-4">
    <header><h1 className="font-display text-3xl font-semibold">Sign-in security</h1>
      <p className="mt-1 text-sm text-muted-foreground">{usesSupabaseAuth() ? `Signed in as ${user.email}` : "This deployment still uses the shared password."}</p></header>
    <Card><CardHeader><CardTitle>Passkeys</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-muted-foreground">Add a passkey from a trusted device to use Face ID, Touch ID, or Windows Hello the next time you sign in.</p>
        {passkeyEnabled() ? <OpsPasskeySettings /> : <p className="text-muted-foreground">Passkeys are not enabled for this deployment.</p>}
      </CardContent></Card>
    <Card><CardHeader><CardTitle>Text codes</CardTitle></CardHeader>
      <CardContent><p className="text-muted-foreground">{phoneSignInEnabled()
        ? "Text codes work only for approved numbers already verified on an Ops Hub account."
        : "Text-code sign-in is not enabled for this deployment."}</p></CardContent></Card>
  </div>;
}
