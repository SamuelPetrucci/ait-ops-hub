"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { outreachConfig } from "@/lib/ops-outreach-env";
import { addressSchema, outreachDraftSchema, reviewOutreach } from "@/lib/ops-outreach";

const route = "/outreach-desk";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

export async function sendReviewedOutreach(input: unknown, snapshot: unknown, approved: unknown) {
  const { supabase } = await requireOwner();
  const config = outreachConfig();
  if (!config.enabled) return { error: "Sending is not enabled for this deployment. No email was sent." };
  const draft = outreachDraftSchema.safeParse(input);
  if (!draft.success || approved !== true || !snapshot || typeof snapshot !== "object")
    return { error: "Review the exact draft and record the recipient’s permission before sending." };
  const exact = reviewOutreach(draft.data, config.sender, config.postalAddress);
  const approval = snapshot as Record<string, unknown>;
  if (approval.recipient !== exact.recipient || approval.sender !== exact.sender ||
      approval.subject !== exact.subject || approval.finalBody !== exact.finalBody || approval.permission !== exact.permission)
    return { error: "Something changed since review. Review the new message before sending." };

  const blocked = await supabase.from("ops_outreach_suppression").select("recipient").eq("recipient", exact.recipient).maybeSingle();
  if (blocked.error) return { error: "Couldn’t verify the opt-out list. No email was sent." };
  if (blocked.data) return { error: "This address is on the opt-out list. No email was sent." };
  const id = randomUUID();
  const envelopeHash = digest(JSON.stringify([exact.sender, exact.recipient, exact.subject, exact.finalBody]));
  const saved = await supabase.from("ops_reviewed_outreach").insert({
    id, envelope_hash: envelopeHash, recipient: exact.recipient, sender: exact.sender, subject: exact.subject,
    body: exact.finalBody, permission_note: exact.permission,
  });
  if (saved.error) return { error: saved.error.code === "23505"
    ? "This message already has a send record, or this recipient has an unresolved send. Check the log before retrying."
    : "Couldn’t record the approval. No email was sent." };

  const finish = async (status: string, providerId?: string) => {
    const update = await supabase.from("ops_reviewed_outreach").update({
      status, provider_id: providerId ?? null, accepted_at: status === "accepted" ? new Date().toISOString() : null,
    }).eq("id", id);
    revalidatePath(route);
    return !update.error;
  };
  // Recheck near dispatch in case a reply opted out after review.
  const nowBlocked = await supabase.from("ops_outreach_suppression").select("recipient").eq("recipient", exact.recipient).maybeSingle();
  if (nowBlocked.error || nowBlocked.data) {
    await finish("failed");
    return { error: "The opt-out check did not clear. No email was sent." };
  }
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: {
        Authorization: `Bearer ${config.key}`, "Content-Type": "application/json", "Idempotency-Key": `ait-ops-${id}`,
      },
      body: JSON.stringify({ from: `AI Transformation LLC <${config.sender}>`, reply_to: config.sender,
        to: [exact.recipient], subject: exact.subject, text: exact.finalBody }),
      signal: AbortSignal.timeout(12000), cache: "no-store",
    });
  } catch {
    await finish("uncertain");
    return { error: "The provider didn’t confirm the result. Check the send log; don’t resend blindly." };
  }
  if (!response.ok) {
    const uncertain = response.status >= 500 || response.status === 409;
    await finish(uncertain ? "uncertain" : "failed");
    return { error: uncertain ? "The provider result is uncertain. Check the send log before retrying."
      : "The mail provider rejected this request. Check the sender configuration and the send log." };
  }
  const payload = await response.json().catch(() => null);
  if (typeof payload?.id !== "string" || !payload.id) {
    await finish("uncertain");
    return { error: "The provider didn’t return a message ID. Check the send log before retrying." };
  }
  if (!await finish("accepted", payload.id)) return { error: "The provider accepted the email, but the log update failed. Do not resend it." };
  return { accepted: true };
}

export async function recordOutreachOptOut(input: unknown) {
  const { supabase } = await requireOwner();
  const value = typeof input === "string" ? input.trim().toLowerCase() : "";
  const email = addressSchema.safeParse(value);
  if (!email.success) return { error: "Enter one valid email address." };
  if (process.env.VERCEL_ENV === "preview") return { error: "Preview doesn’t change the live opt-out list." };
  const result = await supabase.from("ops_outreach_suppression").upsert({ recipient: email.data }, { onConflict: "recipient", ignoreDuplicates: true });
  if (result.error) return { error: "Could not save the opt-out." };
  revalidatePath(route);
  return { saved: true };
}
