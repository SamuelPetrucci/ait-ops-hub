import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PRICING as P, dollars, jobsToCover, localAdsLaunchTotal, localAdsMonthlyTotal, visualizerFirstMonth } from "@/lib/pricing-reference";

export const metadata: Metadata = { title: "Pricing | Ops Hub", robots: { index: false, follow: false } };

const founders = { discount: 200, spots: 5 } as const;

const packages = [
  {
    name: "New website + logo", price: dollars(P.launch), term: "one time",
    scope: "Simple logo, mobile-friendly website, services and portfolio, quote form, domain connection and two rounds of launch revisions.",
    value: "Give referrals and search visitors one place to see the work and ask for a quote.",
  },
  {
    name: "Website redesign", price: dollars(P.redesign), term: "one time",
    scope: "Keep the existing brand; rebuild the page layout, improve the mobile experience and make calling, texting or requesting a quote easier. Includes two rounds of launch revisions.",
    value: "Make it easier for existing visitors to become inquiries before paying for more traffic.",
  },
  {
    name: "Hosting only", price: dollars(P.hosting), term: "per month after launch",
    scope: "Hosting and SSL. Content changes and domain renewal are separate.",
    value: "Keep the site online without paying for a maintenance or marketing plan.",
  },
  {
    name: "Website Care", price: dollars(P.care), term: "per month total", proposed: true,
    scope: "Hosting, uptime and quote-form checks, plus up to two small edits per month such as swapping photos or updating service text.",
    value: "Keep the site current and catch contact problems before they cost an inquiry.",
  },
  {
    name: "Website Care + Local Ads", price: dollars(P.localAds), term: "per month service", proposed: true,
    scope: "Everything in Website Care, plus Google Business Profile upkeep, one locally targeted Google Search campaign and a monthly performance report.",
    value: "Reach people looking for the jobs you actually want, in the towns you serve. Google ad spend is separate.",
  },
  {
    name: "Social Proof add-on", price: dollars(P.social), term: "per month, optional", proposed: true,
    scope: "Four posts using client-provided real job photos: project highlights, before-and-after work or answers to customer questions. Paid boosts require separate approval and a separate budget.",
    value: "Give people recent proof of the work. Track clicks and inquiries, not just likes.",
  },
];

const inventoryOffer = { setup: 5000, monthly: 499 } as const;

const systems = [
  {
    name: "Ecommerce Store Launch",
    setup: 3000, monthly: 299,
    scope: "One storefront, up to 25 products, payments and shipping configuration, order emails, and handoff. Monthly care includes checkout checks and up to two small store updates.",
    value: "Sell and take payment online without chasing order details by phone or DM.",
    measures: "Completed orders, checkout conversion, average order value, repeat orders.",
  },
  {
    name: "AI Inventory Pilot",
    ...inventoryOffer,
    scope: "One location and one supported inventory source. Stock dashboard, low-stock alerts, suggested reorder quantities, and a weekly exception report. The client approves purchase orders and inventory changes.",
    value: "Spend less time checking stock and catch shortages before a sale or job is delayed.",
    measures: "Stockouts, hours spent counting and reconciling, rush orders, inventory discrepancies.",
  },
  {
    name: "Custom Workflow System",
    setup: 7500, monthly: 750,
    scope: "Start with one defined workflow and one supported integration, such as quote-to-job intake, crew scheduling, or timesheets. Monthly support covers monitoring, bug fixes, and minor workflow adjustments in the signed scope.",
    value: "Stop copying the same information across spreadsheets, messages, and tools. Give the team one place to see who owns the next step.",
    measures: "Admin hours per week, turnaround time, missed handoffs, errors and rework.",
  },
  {
    name: "White-label Builder App",
    setup: 2500, monthly: 249,
    scope: "Brand the Builder App for one firm, onboard its team, and set up a separate deployment if included in the quote. Monthly support covers upkeep and minor configuration changes.",
    value: "Show clients concept plans and realistic options under the builder’s own brand, then hand the agreed concept to the design team.",
    measures: "Time to first concept, revisions before sign-off, and hours spent re-explaining client selections.",
  },
];

const quoteRows = [
  { name: "Founders’ Special + hosting", setup: P.launch - founders.discount, monthly: P.hosting, example: (year: number) => `${jobsToCover(year, 600)} extra jobs/year at $600 left per job after direct costs.` },
  { name: "New website + hosting", setup: P.launch, monthly: P.hosting, example: (year: number) => `${jobsToCover(year, 600)} extra jobs/year at $600 left per job after direct costs.` },
  { name: "Redesign + hosting", setup: P.redesign, monthly: P.hosting, example: (year: number) => `${jobsToCover(year, 600)} extra jobs/year at $600 left per job after direct costs.` },
  { name: "Website Care", setup: 0, monthly: P.care, example: () => "On an existing site: fewer missed inquiries and up to two small edits/month." },
  { name: "Website Care + Local Ads", setup: 0, monthly: localAdsMonthlyTotal, example: () => `${jobsToCover(localAdsMonthlyTotal, 750)} extra job/month at $750 left per job. Includes ${dollars(P.starterMedia)} starter Google spend; site build is separate.` },
  { name: "Social Proof add-on", setup: 0, monthly: P.social, example: () => "Four posts/month. Measure inquiries and site visits; paid boosts are separate." },
  { name: "Standalone Builder App", setup: P.visualizerSetup, monthly: P.visualizerMonthly, example: (year: number) => `About ${hoursEachMonth(year, 75)} hours/month saved at $75/hour. No website purchase required.` },
  ...systems.map(({ name, setup, monthly }) => ({
    name, setup, monthly,
    example: (year: number) => name === "Ecommerce Store Launch"
      ? `${jobsToCover(year / 12, 25)} additional orders/month at $25 left per order.`
      : name === "AI Inventory Pilot"
        ? `18 hours/month at $45/hour plus $250/month in avoided rush costs = $12,720/year, or ${dollars(12720 - year)} above the fee.`
        : name === "Custom Workflow System"
          ? `About ${hoursEachMonth(year, 45)} hours/month saved at $45/hour.`
          : `About ${hoursEachMonth(year, 75)} hours/month across the team at $75/hour.`,
  })),
];

function hoursEachMonth(year: number, hourly: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(year / (12 * hourly));
}

const delivery = { hourly: 75, marginTarget: 0.4, foundersTools: 75, inventoryTools: 300, inventoryMonthlyTools: 50 } as const;
const inventoryDirect = 36 * delivery.hourly + delivery.inventoryTools;
const inventoryMonthlyDirect = 3 * delivery.hourly + delivery.inventoryMonthlyTools;
const foundersHours = Math.floor(((P.launch - founders.discount) * (1 - delivery.marginTarget) - delivery.foundersTools) / delivery.hourly);

const sources = [
  ["Google Search Central: Core Web Vitals", "https://developers.google.com/search/docs/appearance/core-web-vitals"],
  ["Google Business Profile: Performance metrics", "https://support.google.com/business/answer/9918094"],
  ["Google Ads: Keyword Planner forecasts", "https://support.google.com/google-ads/answer/3022575"],
  ["Pew Research Center: Americans’ use of social media (2026)", "https://www.pewresearch.org/internet/fact-sheet/social-media/"],
];

export default function PricingPage() {
  return (
    <div className="min-w-0 space-y-6">
      <header className="panel relative overflow-hidden rounded-3xl px-4 py-6 ring-1 ring-ink/10 sm:px-7">
        <div className="mesh" aria-hidden />
        <div className="relative space-y-3">
          <Badge variant="outline">Internal sales reference</Badge>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Pricing</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">Help local customers find you, trust your work and request a quote. Then show what led to inquiries, estimates and jobs. These are reference rates, not a change to existing client agreements.</p>
          <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
            <a href="#founders-special" className="underline underline-offset-4">Founders’ Special</a>
            <a href="#price-map" className="underline underline-offset-4">Price map</a>
            <a href="#delivery-costs" className="underline underline-offset-4">Delivery costs</a>
            <a href="#packages" className="underline underline-offset-4">Packages</a>
            <a href="#numbers" className="underline underline-offset-4">Show the numbers</a>
            <a href="#business-systems" className="underline underline-offset-4">Business systems</a>
            <a href="#addons" className="underline underline-offset-4">Builder options</a>
          </nav>
        </div>
      </header>

      <section aria-labelledby="founders-special" className="scroll-mt-36">
        <Card className="ring-1 ring-signal/30">
          <CardHeader className="space-y-2">
            <Badge variant="outline" className="w-fit">First {founders.spots} businesses only</Badge>
            <h2 id="founders-special" className="font-display text-2xl font-semibold">Founders’ Special</h2>
            <p className="text-sm text-muted-foreground">Get found locally, show real work, and give customers a clear way to ask for a quote.</p>
            <p><strong className="text-3xl tabular-nums">{dollars(P.launch - founders.discount)} total</strong>{" "}
              <span className="text-sm text-muted-foreground">{dollars(founders.discount)} off the standard {dollars(P.launch)} website launch price</span></p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>Free one-hour audit:</strong> Review the current site and Google Business Profile and prioritize the fixes.</li>
              <li><strong>Starter website:</strong> Mobile-friendly pages for services and project photos, call and quote options, and two rounds of minor launch revisions.</li>
              <li><strong>Google Business Profile:</strong> Setup or cleanup of business information, services, photos and the website link. Google controls verification and approval.</li>
            </ul>
            <p><strong>After launch:</strong> {dollars(P.hosting)}/month for hosting. Ongoing updates, ads and domain renewal are separate.</p>
            <p className="text-muted-foreground">If a deeper audit is needed, extra time requires approval at {dollars(P.auditHourly)}/hour and is credited toward the project if the client moves forward.</p>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="price-map" className="space-y-3">
        <h2 id="price-map" className="scroll-mt-36 font-display text-2xl font-semibold">Price map and client break-even</h2>
        <p className="text-sm text-muted-foreground">Setup + 12 monthly payments. The examples use contribution after direct costs or usable time saved; they are not forecasts. Taxes, platform fees, payment processing and AI usage are excluded unless stated. Refer to the package details for proposed rates and scope.</p>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quoteRows.map(({ name, setup, monthly, example }) => {
            const year = setup + 12 * monthly;
            return (
              <li key={name} className="min-w-0">
                <Card className="h-full">
                  <CardHeader className="pb-2"><CardTitle>{name}</CardTitle></CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <dl className="grid grid-cols-3 gap-2 tabular-nums">
                      <div><dt className="text-xs text-muted-foreground">Setup</dt><dd className="font-semibold">{setup ? dollars(setup) : "None"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Monthly</dt><dd className="font-semibold">{dollars(monthly)}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Year one</dt><dd className="font-semibold">{dollars(year)}</dd></div>
                    </dl>
                    <p>{example(year)}</p>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="delivery-costs" className="space-y-3">
        <h2 id="delivery-costs" className="scroll-mt-36 font-display text-2xl font-semibold">What it costs AIT to deliver</h2>
        <p className="text-sm text-muted-foreground">Internal planning assumptions, not vendor quotes: value labor at {dollars(delivery.hourly)}/hour. The amount left after direct costs is before overhead and taxes.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>AI inventory pilot · setup</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>6 hours to review the workflow and clean item data, 12 to connect one inventory source, 8 for alerts and dashboard, 6 for testing, and 4 for training.</p>
              <p><strong>{dollars(36 * delivery.hourly)} labor + {dollars(delivery.inventoryTools)} tools = {dollars(inventoryDirect)} direct cost.</strong> At {dollars(inventoryOffer.setup)} setup, {dollars(inventoryOffer.setup - inventoryDirect)} remains before overhead and taxes.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>AI inventory pilot · monthly support</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>Budget 3 hours for monitoring, troubleshooting and minor adjustments, plus {dollars(delivery.inventoryMonthlyTools)} for infrastructure and monitoring.</p>
              <p><strong>{dollars(inventoryMonthlyDirect)} direct cost.</strong> At {dollars(inventoryOffer.monthly)}/month, {dollars(inventoryOffer.monthly - inventoryMonthlyDirect)} remains before overhead and taxes. Quote new integrations, locations, and features separately.</p>
            </CardContent>
          </Card>
        </div>
        <p className="rounded-xl border p-3 text-sm"><strong>Founders’ Special:</strong> At a {Math.round(delivery.marginTarget * 100)}% gross-margin target and {dollars(delivery.foundersTools)} per job in direct expenses, there’s room for <strong>{foundersHours} labor hours</strong> on a sold project, including its free audit. Track time on all five. Time spent on audits that do not convert is a separate sales cost.</p>
      </section>

      <section aria-labelledby="packages" className="space-y-3">
        <h2 id="packages" className="scroll-mt-36 font-display text-2xl font-semibold">Website and marketing packages</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {packages.map(({ name, price, term, scope, value, proposed }) => (
            <Card key={name} className="min-w-0">
              <CardHeader className="space-y-2">
                {proposed && <Badge variant="outline" className="w-fit">Proposed</Badge>}
                <CardTitle>{name}</CardTitle>
                <p><span className="text-2xl font-semibold tabular-nums">{price}</span>{" "}<span className="text-sm text-muted-foreground">{term}</span></p>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>{scope}</p>
                <p className="text-muted-foreground">{value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Hosting is already included in Website Care and Website Care + Local Ads. Do not add the hosting-only charge to either plan.</p>
      </section>

      <section aria-labelledby="numbers" className="space-y-3">
        <h2 id="numbers" className="scroll-mt-36 font-display text-2xl font-semibold">Show the numbers</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>What the client pays</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><strong>{dollars(localAdsMonthlyTotal)} / month</strong> = {dollars(P.localAds)} for service + {dollars(P.starterMedia)} starter Google budget. Google bills ad spend separately.</p>
              <p><strong>{dollars(localAdsLaunchTotal)} for launch and month one</strong> if they also need a new site or redesign. Social and optional boosts are additional.</p>
              <p>At an assumed $3–$5 per ad click, the starter media budget buys about <strong>{Math.floor(P.starterMedia / 5)}–{Math.floor(P.starterMedia / 3)} clicks</strong>. This is example math. Check Keyword Planner for the actual service and towns before quoting expected traffic.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>When does it pay for itself?</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>If a booked job leaves <strong>$750 after direct costs</strong>, {jobsToCover(localAdsMonthlyTotal, 750)} additional job covers the ongoing program at the starter budget. At <strong>$250 after direct costs</strong>, it takes {jobsToCover(localAdsMonthlyTotal, 250)} jobs.</p>
              <p>If 200 visits produce a 2% inquiry rate, that’s 4 inquiries. At 4%, that’s 8 from the same traffic. This illustrates the value of improving the site, not a promised lift.</p>
              <p className="text-muted-foreground">Use the client’s actual job economics. These examples exclude launch costs and add-ons and do not guarantee calls, leads or jobs.</p>
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle>Monthly scorecard and evidence</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="font-semibold">Ad spend → impressions and clicks → qualified inquiries → estimates → jobs won</p>
            <p>Report completed quote forms and verified qualified calls where tracked. Separate Google Business Profile website clicks and call-button taps from answered calls. Count jobs won only when the client confirms them.</p>
            <p>Google’s good-load target for main page content is 2.5 seconds. Pew’s 2026 U.S. adult survey reports 70% use Facebook, 51% Instagram and 84% YouTube. National usage is not a local reach estimate.</p>
            <ul className="space-y-1">
              {sources.map(([label, url]) => <li key={url}><a href={url} className="font-medium underline underline-offset-4">{label}</a></li>)}
            </ul>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="business-systems" className="space-y-3">
        <h2 id="business-systems" className="scroll-mt-36 font-display text-2xl font-semibold">Business systems and retainers</h2>
        <p className="text-sm text-muted-foreground">Proposed starting prices, not fixed bids. Agree on one problem, record a baseline, and define what a successful first 30–60 days looks like before quoting.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {systems.map(({ name, setup, monthly, scope, value, measures }) => (
            <Card key={name} className="min-w-0">
              <CardHeader className="space-y-2">
                <Badge variant="outline" className="w-fit">Proposed · starting at</Badge>
                <CardTitle>{name}</CardTitle>
                <p className="text-lg font-semibold tabular-nums">{dollars(setup)} setup + {dollars(monthly)}/mo</p>
                <p className="text-sm text-muted-foreground">{dollars(setup + monthly)} for setup and month one, before third-party costs</p>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p><strong>Value:</strong> {value}</p>
                <p><strong>Includes:</strong> {scope}</p>
                <p><strong>Measure:</strong> {measures}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Payment processing, platform plans, third-party licenses, AI usage, large imports, additional integrations, and new features are separate. Simple Builder App pilots can start on the shared app without paying for white-label.</p>
      </section>

      <section aria-labelledby="addons" className="space-y-3">
        <h2 id="addons" className="scroll-mt-36 font-display text-2xl font-semibold">Builder and custom options</h2>
        <Card>
          <CardContent className="space-y-3 text-sm">
            <p><strong>Builder App Pilot · Proposed:</strong> {dollars(P.visualizerSetup)} setup + {dollars(P.visualizerMonthly)}/month ({dollars(visualizerFirstMonth)} first month). Standalone on the shared app; no website purchase required. Walk through one upcoming project and show clients editable concepts and realistic stills before passing them to the drafter, designer or architect. Measure time to first client-ready concept and design revisions before handoff. Confirm rendering allowance before signing. Not construction or permit drawings.</p>
            <p><strong>Build animation, standalone Google Business Profile setup and custom software:</strong> Quote separately based on scope.</p>
            <p><strong>Audit:</strong> First hour free, then {dollars(P.auditHourly)}/hour. Paid audit time is credited toward the project.</p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
