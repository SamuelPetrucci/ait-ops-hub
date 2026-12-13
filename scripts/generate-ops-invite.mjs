import { createClient } from "@supabase/supabase-js";

// Explicit isolated environment, origin and recipient; no implicit local or production defaults.
// This provisions an invitation only. It does not grant owner access or send email.
const [email, rawOrigin] = process.argv.slice(2);
const url = process.env.OPS_INVITE_SUPABASE_URL;
const key = process.env.OPS_INVITE_SUPABASE_SECRET;
const confirmation = process.env.OPS_INVITE_CONFIRM_PROJECT;
let origin;
try { origin = new URL(rawOrigin); } catch { process.exitCode = 1; }
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !origin ||
    origin.protocol !== "https:" || origin.username || origin.password ||
    !url || !key || !confirmation || new URL(url).hostname !== confirmation) {
  console.error("Pass the intended email and HTTPS Ops Hub origin, and set the invite Auth URL, secret, and matching hostname explicitly.");
  process.exit(1);
}
const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth;
const { data, error } = await auth.admin.generateLink({ type: "invite", email });
if (error || !data?.properties?.hashed_token || !data.user?.id) {
  console.error("Unable to create the invite. Confirm the Auth environment and that this address is eligible for an invite.");
  process.exit(1);
}
const link = new URL("/login/setup", origin.origin);
link.hash = new URLSearchParams({ invite: data.properties.hashed_token }).toString();
console.log("Before redeeming, assign trusted owner metadata and allowlist this exact ID on the intended deployment:");
console.log(data.user.id);
console.log("Private one-time link: give only to the verified owner. It is equivalent to a credential.");
console.log(link.href);
