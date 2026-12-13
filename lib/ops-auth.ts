import "server-only";
import type { User } from "@supabase/supabase-js";

export function usesSupabaseAuth() {
  return process.env.OPS_AUTH_MODE === "supabase" ||
    (process.env.OPS_AUTH_MODE !== "legacy" && process.env.VERCEL_ENV === "preview");
}

export function opsOwner(user: User | null | undefined): user is User {
  const owners = new Set((process.env.OPS_AUTH_OWNER_IDS || "").split(",").map((id) => id.trim().toLowerCase()).filter(Boolean));
  return !!user && !user.is_anonymous && !!(user.email_confirmed_at || user.phone_confirmed_at) &&
    user.app_metadata?.role === "owner" && owners.has(user.id.toLowerCase());
}

export function opsPhoneAllowed(phone: string) {
  return phoneSignInEnabled() && /^\+[1-9]\d{7,14}$/.test(phone) &&
    (process.env.OPS_AUTH_SMS_NUMBERS || "").split(",").some((value) => value.trim() === phone);
}

export function phoneSignInEnabled() {
  return usesSupabaseAuth() && process.env.OPS_AUTH_SMS_ENABLED === "1" &&
    !!process.env.OPS_AUTH_SMS_NUMBERS?.trim();
}

export function passkeyEnabled() {
  return usesSupabaseAuth() && process.env.OPS_AUTH_PASSKEYS_ENABLED === "1";
}

export function safeOpsNext(value: unknown) {
  if (typeof value !== "string" || value.length > 1500 || !value.startsWith("/") ||
      value.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(value)) return "/";
  try {
    const target = new URL(value, "https://ops.invalid");
    if (target.origin !== "https://ops.invalid" || /^\/(?:login|api)(?:\/|$)/.test(target.pathname)
      || /^\/(?:\/|%2f|%5c)/i.test(target.pathname)) return "/";
    return target.pathname + target.search + target.hash;
  } catch { return "/"; }
}
