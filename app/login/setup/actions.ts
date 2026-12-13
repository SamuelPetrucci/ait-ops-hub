"use server";

import { createClient as createAuthClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/supabase/public-env";
import { createClient as createCookieClient } from "@/lib/supabase/server";
import { opsOwner, usesSupabaseAuth } from "@/lib/ops-auth";

export async function acceptOpsInvite(form: FormData) {
  const tokenHash = form.get("invite");
  const password = form.get("password");
  if (!usesSupabaseAuth()) return { error: "Account setup is unavailable on this deployment." };
  if (typeof tokenHash !== "string" || !/^[\w-]{24,256}$/.test(tokenHash)) {
    return { error: "Open the private setup link you were given, or enter its setup code." };
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    return { error: "Choose a password between 12 and 128 characters." };
  }

  // Keep the invite session out of the browser until access and password setup both pass.
  const { url, key } = publicEnv();
  const auth = createAuthClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;
  const claim = await auth.verifyOtp({ token_hash: tokenHash, type: "invite" });
  if (claim.error || !claim.data.session || !opsOwner(claim.data.user) || !claim.data.user.email) {
    if (claim.data.session) await auth.signOut({ scope: "local" });
    return { error: "This invitation is invalid, expired, or not approved for Ops Hub. Ask for a new private setup link." };
  }
  const update = await auth.updateUser({ password });
  if (update.error || !opsOwner(update.data.user) || update.data.user.id !== claim.data.user.id) {
    await auth.signOut({ scope: "local" });
    return { error: "The password wasn’t saved. Ask for a fresh setup link, then try a stronger password." };
  }

  const client = await createCookieClient();
  const signIn = await client.auth.signInWithPassword({ email: claim.data.user.email, password });
  if (signIn.error || !opsOwner(signIn.data.user) || signIn.data.user.id !== claim.data.user.id) {
    if (signIn.data.session) await client.auth.signOut({ scope: "local" });
    await auth.signOut({ scope: "local" });
    return { ready: true, signedIn: false };
  }
  await auth.signOut({ scope: "local" });
  return { ready: true, signedIn: true };
}
