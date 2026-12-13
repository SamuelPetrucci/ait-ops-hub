const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const dollars = (number: number) => usd.format(number);

export const PRICING = {
  launch: 950,
  redesign: 950,
  hosting: 33,
  care: 129,
  localAds: 399,
  starterMedia: 150,
  social: 150,
  visualizerSetup: 500,
  visualizerMonthly: 99,
  auditHourly: 150,
} as const;

export const localAdsMonthlyTotal = PRICING.localAds + PRICING.starterMedia;
export const localAdsLaunchTotal = PRICING.launch + localAdsMonthlyTotal;
export const visualizerFirstMonth = PRICING.visualizerSetup + PRICING.visualizerMonthly;

/** These examples use contribution after direct job costs, not job revenue. */
export const jobsToCover = (total: number, contributionPerJob: number) => Math.ceil(total / contributionPerJob);
