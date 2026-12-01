export function isQuotaError(message: string | undefined) {
  return /exceed_cached_egress_quota|restricted due to the following violations/i.test(message || "");
}
