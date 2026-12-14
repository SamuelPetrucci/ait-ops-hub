"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import { salesEvent, salesWritesEnabled } from "@/lib/sales-ingest";
import { SALES_STATUS_KEYS } from "@/lib/sales-interactions";

const update = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("status"), value: z.enum(SALES_STATUS_KEYS) }),
  z.object({ operation: z.literal("done") }),
  z.object({ operation: z.literal("snooze"), value: z.enum(["1", "3", "7"]) }),
  z.object({ operation: z.literal("schedule"), value: z.iso.date() }),
]);

export async function updateSalesProspect(form: FormData) {
  const { supabase } = await requireOwner();
  const key = z.uuid().safeParse(form.get("prospect"));
  if (!key.success) redirect("/sales-desk?result=invalid");
  const parsed = update.safeParse({ operation: form.get("operation"), value: form.get("value") });
  const target = form.get("return_to") === "queue" ? "/sales-desk" : `/sales-desk?prospect=${key.data}`;
  const result = (code: string) => redirect(`${target}${target.includes("?") ? "&" : "?"}result=${code}#${form.get("return_to") === "queue" ? "follow-up-queue" : "history"}`);
  if (!parsed.success) return result("invalid");
  if (!salesWritesEnabled()) return result("readonly");
  const { error } = await supabase.rpc("ops_update_sales_prospect", {
    prospect: key.data,
    operation: parsed.data.operation,
    next_value: "value" in parsed.data ? parsed.data.value : null,
  });
  if (error) return result("failed");
  for (const path of ["/sales-desk", "/crm", "/prospect-map", "/follow-ups", `/companies/${key.data}`]) revalidatePath(path);
  return result("saved");
}

export async function logSalesNote(form: FormData) {
  const { supabase } = await requireOwner();
  const result = (code: string) => redirect(`/sales-desk?prospect=${id.data}&result=${code}#history`);
  const id = z.uuid().safeParse(form.get("prospect"));
  if (!id.success) redirect("/sales-desk?result=invalid");
  if (!salesWritesEnabled()) return result("readonly");
  const { data } = await supabase.from("prospects").select("company").eq("id", id.data).maybeSingle();
  if (!data) return result("failed");
  // Selected UUID is carried to SQL so manual logging works even on duplicate-name companies.
  const parsed = salesEvent.safeParse({
    event_id: String(form.get("event_id") || ""),
    prospect: { company: data.company },
    occurred_at: new Date().toISOString(), actor: "Samuel · Sales Desk",
    channel: form.get("channel"), direction: form.get("direction"),
    content: form.get("content"),
  });
  if (!parsed.success) return result("invalid");
  const { error } = await supabase.rpc("ops_ingest_interaction", { payload: { ...parsed.data, selected_prospect_id: id.data } });
  if (error) return result("failed");
  for (const path of ["/sales-desk", "/prospect-map", "/follow-ups", `/companies/${id.data}`]) revalidatePath(path);
  return result("saved");
}
