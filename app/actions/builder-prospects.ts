"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import { builderReviewMode } from "@/lib/builder-prospect-env";
import {
  BUILDER_STATUSES, type BuilderActivity, type BuilderProspect, type BuilderStatus,
} from "@/lib/builder-prospects";

const idSchema = z.string().regex(/^[a-z0-9-]{1,80}$/);
const statusValues = Object.keys(BUILDER_STATUSES) as [BuilderStatus, ...BuilderStatus[]];
const editSchema = z.object({
  id: idSchema,
  revision: z.number().int().min(0).max(2147483646),
  status: z.enum(statusValues),
  nextAction: z.string().trim().max(400),
  note: z.string().trim().max(2000),
});

export async function saveBuilderProspect(input: unknown): Promise<{ prospect: BuilderProspect } | { error: string }> {
  const { supabase } = await requireOwner();
  if (builderReviewMode()) return { error: "Preview edits are saved only in this browser tab." };
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the outreach status and field lengths." };
  const { id, revision, status, nextAction, note } = parsed.data;
  const { data, error } = await supabase.rpc("save_builder_prospect", {
    p_id: id, p_revision: revision, p_status: status, p_next_action: nextAction, p_note: note,
  });
  if (error || !data) {
    if (error?.code === "40001") return { error: "This prospect was edited elsewhere. Refresh before saving." };
    if (error?.code === "P0002") return { error: "This prospect no longer exists." };
    return { error: "Could not save. Your edits are still here." };
  }
  revalidatePath("/builder-prospects");
  return { prospect: data as BuilderProspect };
}

export async function loadBuilderActivity(id: string): Promise<{ activity: BuilderActivity[] } | { error: string }> {
  const { supabase } = await requireOwner();
  if (builderReviewMode()) return { activity: [] };
  if (!idSchema.safeParse(id).success) return { error: "Invalid prospect." };
  const { data, error } = await supabase.from("builder_prospect_activity")
    .select("id, prospect_id, kind, body, old_status, new_status, old_next_action, new_next_action, created_at")
    .eq("prospect_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (error) return { error: "Could not load the activity log." };
  return { activity: (data ?? []) as BuilderActivity[] };
}
