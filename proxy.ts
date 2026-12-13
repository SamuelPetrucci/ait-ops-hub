import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionValid } from "@/lib/session";
import { opsOwner, safeOpsNext, usesSupabaseAuth } from "@/lib/ops-auth";
import { publicEnv } from "@/lib/supabase/public-env";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // The webhook authenticates with its own signature. Preserve its existing behavior.
  if (path.startsWith("/api/linq/")) {
    if (!usesSupabaseAuth() && sessionValid(request.cookies.get(SESSION_COOKIE)?.value)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }
  const login = path === "/login" || path.startsWith("/login/");
  let response = NextResponse.next({ request });
  let signedIn = false;
  let pendingCookies: (() => void)[] = [];

  if (usesSupabaseAuth()) {
    // Validate with Auth rather than trusting client cookie contents.
    const { url, key } = publicEnv();
    const client = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(nextCookies) {
          nextCookies.forEach(({name, value}) => request.cookies.set(name, value));
          pendingCookies = [...pendingCookies, ...nextCookies.map(({name, value, options}) =>
            () => { response.cookies.set(name, value, options); })];
          response = NextResponse.next({ request });
        },
      },
    });
    const { data, error } = await client.auth.getUser();
    signedIn = !error && opsOwner(data.user);
  } else {
    signedIn = sessionValid(request.cookies.get(SESSION_COOKIE)?.value);
  }

  if (!signedIn && !login) {
    const destination = new URL("/login", request.url);
    if (path !== "/") destination.searchParams.set("next", safeOpsNext(path + request.nextUrl.search));
    response = NextResponse.redirect(destination);
  } else if (signedIn && login && request.method === "GET") {
    const next = safeOpsNext(request.nextUrl.searchParams.get("next"));
    response = NextResponse.redirect(new URL(next, request.url));
  }

  pendingCookies.forEach((write) => write());
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
