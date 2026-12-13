import "server-only";

// A branch review should never read or mutate live builder outreach.
export function builderReviewMode() {
  return process.env.VERCEL_ENV === "preview" || (
    process.env.NODE_ENV !== "production" && process.env.BUILDER_PROSPECTS_DEMO === "1"
  );
}
