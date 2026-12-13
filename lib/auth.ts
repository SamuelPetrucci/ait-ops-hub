import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionValid } from "@/lib/session";
import { createAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { opsOwner, usesSupabaseAuth } from "@/lib/ops-auth";

const validatedIdentity = cache(async () => {
  if (usesSupabaseAuth()) {
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !opsOwner(data.user)) return null;
    return { id: data.user.id, email: data.user.email || data.user.phone || "Ops" };
  }
  const jar = await cookies();
  if (!sessionValid(jar.get(SESSION_COOKIE)?.value)) return null;
  return { id: null, email: "Ops" };
});

export async function requireOwner() {
  const user = await validatedIdentity();
  if (!user) redirect("/login");
  return { supabase: createAdmin(), user };
}
