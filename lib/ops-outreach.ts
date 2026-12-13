import { z } from "zod";

export const addressSchema = z.email().max(254);
export const outreachDraftSchema = z.object({
  recipient: addressSchema,
  company: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/),
  body: z.string().trim().min(5).max(4000),
  permission: z.string().trim().min(10).max(400),
});

export const outreachReviewSchema = outreachDraftSchema.extend({ permission: z.string().trim().max(400) });

export type OutreachDraft = z.infer<typeof outreachDraftSchema>;
export type OutreachReview = OutreachDraft & { sender: string; finalBody: string };

export function defaultOutreach(company: string) {
  return {
    subject: `Website idea for ${company}`,
    body: `Hi, I’m Samuel with AI Transformation in Groton. I have an idea for making it easier for homeowners to see the work ${company} does and request a quote. Would you be open to a quick look?`,
  };
}

export function reviewOutreach(draft: OutreachDraft, sender: string, postalAddress: string): OutreachReview {
  return { ...draft, recipient: draft.recipient.trim().toLowerCase(), sender,
    finalBody: `${draft.body}\n\nSamuel Petrucci\nAI Transformation LLC\n${postalAddress}\n\nBusiness outreach from AI Transformation LLC. If you don’t want further emails from me, reply “unsubscribe.”` };
}
