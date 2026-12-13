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
            <a href="#packages" className="underline underline-offset-4">Packages</a>
            <a href="#numbers" className="underline underline-offset-4">Show the numbers</a>
            <a href="#addons" className="underline underline-offset-4">Builder options</a>
          </nav>
        </div>
      </header>

      <section aria-labelledby="founders-special" className="scroll-mt-36">
        <Card className="ring-1 ring-signal/30">
          <CardHeader className="space-y-2">
            <Badge variant="outline" className="w-fit">First {founders.spots} businesses only</Badge>
            <h2 id="founders-special" className="font-display text-2xl font-semibold">Founders’ Special</h2>
            <p className="text-sm text-muted-foreground">Starter website + Google Business Profile</p>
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

      <section aria-labelledby="addons" className="space-y-3">
        <h2 id="addons" className="scroll-mt-36 font-display text-2xl font-semibold">Builder and custom options</h2>
        <Card>
          <CardContent className="space-y-3 text-sm">
            <p><strong>Builder Visualizer Pilot · Proposed:</strong> {dollars(P.visualizerSetup)} setup + {dollars(P.visualizerMonthly)}/month ({dollars(visualizerFirstMonth)} first month). Walk through one upcoming project and show clients editable concepts and realistic stills before passing them to the drafter, designer or architect. Confirm rendering allowance before signing. Not construction or permit drawings.</p>
            <p><strong>Build animation, standalone Google Business Profile setup and custom software:</strong> Quote separately based on scope.</p>
            <p><strong>Audit:</strong> First hour free, then {dollars(P.auditHourly)}/hour. Paid audit time is credited toward the project.</p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
