"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accessPassword, passwordsMatch, SESSION_COOKIE, sessionToken } from "@/lib/session";
import { opsOwner, opsPhoneAllowed, phoneSignInEnabled, safeOpsNext, usesSupabaseAuth } from "@/lib/ops-auth";
import { createClient } from "@/lib/supabase/server";

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export async function signIn(formData: FormData) {
  const password = field(formData, "password");
  const next = safeOpsNext(formData.get("next"));
  const fail = (code: string): never => redirect(`/login?error=${code}&next=${encodeURIComponent(next)}`);
  if (usesSupabaseAuth()) {
    const email = field(formData, "email").trim();
    if (!email || email.length > 254 || !password || password.length > 1024) fail("invalid");
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !opsOwner(data.user)) {
      if (data.session) await supabase.auth.signOut({ scope: "local" });
      fail("invalid");
    }
    redirect(next);
  }

  if (!accessPassword()) fail("unavailable");
  if (!passwordsMatch(password)) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    fail("invalid");
  }
  const jar = await cookies();
  const session = sessionToken();
  jar.set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: session.maxAge,
  });
  redirect(next);
}

export async function sendOpsPhoneCode(value: string) {
  if (!phoneSignInEnabled()) return { error: "Phone sign-in is not configured." };
  const phone = typeof value === "string" ? value.trim() : "";
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return { error: "Enter your number with its country code, such as +1." };
  // Keep the response the same for numbers that aren't enabled, and don't send them SMS.
  if (opsPhoneAllowed(phone)) {
    const supabase = await createClient();
    await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
  }
  return { sent: true };
}

export async function verifyOpsPhoneCode(value: string, code: string) {
  const phone = typeof value === "string" ? value.trim() : "";
  const token = typeof code === "string" ? code.trim() : "";
  const failure = { error: "The code is invalid or expired, or the number is not enabled for this hub." };
  if (!opsPhoneAllowed(phone) || !/^\d{6}$/.test(token)) return failure;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
  if (error || !opsOwner(data.user)) {
    if (data.session) await supabase.auth.signOut({ scope: "local" });
    return failure;
  }
  return { ok: true };
}
