import "server-only";
import { addressSchema } from "@/lib/ops-outreach";

export function outreachConfig() {
  const sender = process.env.OPS_OUTREACH_FROM?.trim() ?? "";
  const postalAddress = process.env.OPS_OUTREACH_POSTAL_ADDRESS?.trim() ?? "";
  const key = process.env.OPS_OUTREACH_RESEND_KEY?.trim() ?? "";
  return { sender, postalAddress, key,
    enabled: process.env.VERCEL_ENV !== "preview" && process.env.OPS_OUTREACH_SEND_ENABLED === "1" &&
      addressSchema.safeParse(sender).success && postalAddress.length >= 10 && postalAddress.length <= 400 && !!key,
  };
}
