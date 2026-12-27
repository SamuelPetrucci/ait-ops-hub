import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Bearer-token check for machine callers. Fails closed when the secret is unset. */
export function hasSecret(request: Request, secret: string | undefined) {
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") || "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}
