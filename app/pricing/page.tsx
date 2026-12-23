"use client";

import Link from "next/link";
import { Check, Sparkles, X, HelpCircle, ShieldCheck, Zap } from "lucide-react";
import { Navbar } from "@/components/site/navbar";
import { SiteFooter } from "@/components/site/footer";
import { SUBSCRIPTION_PLANS, type ActivatablePlan } from "@/lib/plans";
import { BusinessGrowthCard } from "@/components/site/business-growth-card";

/**
 * Pricing comes from the same catalog the app enforces, so the public page
 * cannot drift from the limits in PLAN_LIMITS. Only monthly billing exists;
 * there is no annual price or annual checkout to advertise.
 */
const TIER_COPY: Record<ActivatablePlan, { tag: string; description: string; cta: string }> = {
  STARTER: {
    tag: "For getting started",
    description: "Connect one Google Business profile and manage feedback for it.",
    cta: "Start free",
  },
  GROWTH: {
    tag: "For growing businesses",
    description: "More response drafts and QR codes for a single location.",
    cta: "Get Growth",
  },
  SCALE: {
    tag: "For multi-location brands",
    description: "Up to four locations with no caps on response drafts or QR codes.",
    cta: "Get Scale",
  },
};

const tiers = SUBSCRIPTION_PLANS.map((p) => ({
  name: p.name,
  plan: p.id,
  monthly: p.priceMonthly,
  priceLabel: p.priceLabel,
  features: p.features,
  popular: Boolean(p.popular),
  ...TIER_COPY[p.id],
}));

const compareRows = [
  { label: "Google Business profile connections", free: "1", growth: "1", scale: "4", growthPlan: "4" },
  { label: "AI-assisted reply drafts / month", free: "10", growth: "150", scale: "Unlimited", growthPlan: "Unlimited" },
  { label: "Feedback QR codes", free: "1", growth: "2", scale: "Unlimited", growthPlan: "Unlimited" },
  { label: "Social connections", free: "Up to 2", growth: "Up to 5", scale: "All", growthPlan: "All" },
  { label: "Team members", free: "2", growth: "10", scale: "Unlimited", growthPlan: "Unlimited" },
  { label: "Business information and opening hours", free: true, growth: true, scale: true, growthPlan: true },
  { label: "Customer feedback inbox", free: true, growth: true, scale: true, growthPlan: true },
  { label: "Search and Maps performance", free: true, growth: true, scale: true, growthPlan: true },
  { label: "Business posts and media", free: true, growth: true, scale: true, growthPlan: true },
  { label: "Support", free: "Email", growth: "Email", scale: "Email", growthPlan: "Email" },
  { label: "Custom website", free: false, growth: false, scale: false, growthPlan: true },
  { label: "GMB profile creation and optimisation", free: false, growth: false, scale: false, growthPlan: "Terms apply" },
];
const faqs = [
  { q: "Do I need a credit card to start?", a: "No. The Free plan costs nothing and requires only a Google account. You'll only be asked for payment when you upgrade to Growth or Scale." },
  { q: "Can I change plans or cancel anytime?", a: "Yes. Upgrade, downgrade, or cancel from your dashboard. Cancellation stops the next renewal and you keep access until the end of the period you've already paid for. Fees already paid are not refunded — see our Terms & Conditions." },
  { q: "Is billing monthly or yearly?", a: "All plans are billed monthly. The Free plan is free. Growth is ₹699 per month and Scale is ₹1,499 per month. Prices are exclusive of GST. The Business Growth Plan is arranged with sales and is not charged from the form." },
  { q: "How does response drafting work?", a: "Free includes 10 reply drafts per month, Growth includes 150, and Scale has no monthly cap. Drafts are prepared for you to review and edit. Where AI assistance is enabled it is used; otherwise drafts follow your configured tone and rules. Nothing is published without your approval." },
  { q: "How do customer feedback invitations work?", a: "Review Hub QR codes open the same neutral feedback page for every customer. Customers write and submit their own experiences. We do not filter customers by rating, write reviews for them, or offer incentives for positive feedback." },
  { q: "Can agencies manage multiple clients?", a: "Yes. Agencies can manage the client profiles they are authorized to manage, with separate workspaces and role-based access. Contact us to discuss a multi-client setup." },
  { q: "How is my Google data handled?", a: "Your Google credentials are encrypted at rest, every workspace is isolated, access is role-based, and privileged actions are recorded in an audit log. AI features use the providers listed in our Privacy Policy. You can disconnect Google or request deletion." },
  { q: "Which plan do I start on?", a: "The one you pick when you sign up. You can stay on Free as long as you like, and upgrade or switch plans anytime from your dashboard." },
];

// No money-back guarantee is offered, so nothing here may imply one. The Free
// plan is how someone evaluates the product before paying.
const guarantees = [
  { icon: ShieldCheck, title: "Try before you pay", body: "Start on the Free plan — no card required until you upgrade." },
  { icon: Zap, title: "Quick setup", body: "Connect your Google Business Profile and set up your locations." },
  { icon: HelpCircle, title: "Real humans", body: "Email and phone support from the team that builds the product." },
];

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <Check className="mx-auto h-4 w-4 text-primary" strokeWidth={2.5} />;
  if (v === false) return <X className="mx-auto h-4 w-4 text-muted-foreground/40" />;
  return <span className="text-sm text-foreground/90">{v}</span>;
}

export default function PricingPage() {

  return (
    <div className="relative overflow-x-clip bg-background text-foreground">
      <Navbar />
      <main className="pt-32 pb-24">
        {/* Hero */}
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-mesh opacity-70" />
          <div className="mx-auto max-w-4xl px-6 text-center">
            <div className="mx-auto flex max-w-fit items-center gap-2 rounded-full border border-border bg-white/60 px-3 py-1 text-[12px] font-medium text-foreground/80 shadow-soft backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Pricing
            </div>
            <h1 className="mt-6 text-5xl font-bold tracking-tight md:text-6xl">
              Plans that grow with{" "}
              <span className="text-gradient">your business</span>.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
              Start free. Upgrade when you need more. Simple monthly billing,
              no credit card required to begin, and no surprise line items.
            </p>
          </div>
        </section>

        {/* Tier cards */}
        <section className="mx-auto mt-16 grid max-w-6xl gap-6 px-6 md:grid-cols-3">
          {tiers.map((t) => (
            <div key={t.name} className={"relative flex flex-col rounded-2xl border p-8 shadow-soft transition hover:-translate-y-1 " + (t.popular ? "border-primary/30 bg-card shadow-elevated" : "border-border bg-card")}>
              {t.popular && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[image:var(--gradient-brand)] px-3 py-1 text-[11px] font-semibold text-white shadow-glow">Most popular</span>}
              <div className="text-sm font-medium text-muted-foreground">{t.tag}</div>
              <div className="mt-1 text-2xl font-bold">{t.name}</div>
              <p className="mt-2 text-sm text-muted-foreground">{t.description}</p>
              <div className="mt-5">
                <div className="flex items-end gap-1">
                  <div className="text-5xl font-bold tracking-tight">
                    {t.monthly === 0 ? "Free" : "₹" + t.monthly.toLocaleString("en-IN")}
                  </div>
                  {t.monthly > 0 && <div className="mb-2 text-sm text-muted-foreground">/ month</div>}
                </div>
                {t.monthly > 0 && <div className="mt-1 text-xs text-muted-foreground">Billed monthly · GST extra</div>}
              </div>
              <ul className="mt-6 space-y-3 text-sm">
                {t.features.map((f) => (
                  <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{f}</span></li>
                ))}
              </ul>
              <Link
                href={`/auth?mode=signup&plan=${t.plan}`}
                className={"mt-8 inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition " + (t.popular ? "bg-foreground text-background hover:-translate-y-0.5" : "border border-border bg-card text-foreground hover:bg-muted")}
              >
                {t.cta}
              </Link>
            </div>
          ))}
        </section>

        <section className="mx-auto mt-6 max-w-6xl px-6">
          <BusinessGrowthCard />
        </section>

        {/* Guarantees */}
        <section className="mx-auto mt-20 grid max-w-6xl gap-6 px-6 md:grid-cols-3">
          {guarantees.map((g) => (
            <div key={g.title} className="flex items-start gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[image:var(--gradient-brand)] text-white shadow-glow"><g.icon className="h-5 w-5" /></div>
              <div><div className="font-semibold">{g.title}</div><p className="mt-1 text-sm text-muted-foreground">{g.body}</p></div>
            </div>
          ))}
        </section>

        {/* Compare table */}
        <section className="mx-auto mt-24 max-w-6xl px-6">
          <div className="text-center">
            <div className="text-sm font-semibold uppercase tracking-wider text-primary">Compare plans</div>
            <h2 className="mt-3 text-4xl font-bold tracking-tight">Every feature, side by side.</h2>
          </div>
          <div className="mt-10 overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="px-6 py-4 text-left font-semibold">Feature</th>
                    <th className="px-6 py-4 text-center font-semibold">Free</th>
                    <th className="px-6 py-4 text-center font-semibold text-primary">Growth</th>
                    <th className="px-6 py-4 text-center font-semibold">Scale</th>
                    <th className="px-6 py-4 text-center font-semibold">Business Growth</th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((r, i) => (
                    <tr key={r.label} className={i % 2 === 0 ? "border-b border-border/60" : "border-b border-border/60 bg-muted/20"}>
                      <td className="px-6 py-3 font-medium text-foreground/90">{r.label}</td>
                      <td className="px-6 py-3 text-center"><Cell v={r.free} /></td>
                      <td className="px-6 py-3 text-center"><Cell v={r.growth} /></td>
                      <td className="px-6 py-3 text-center"><Cell v={r.scale} /></td>
                      <td className="px-6 py-3 text-center"><Cell v={r.growthPlan} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto mt-24 max-w-4xl px-6">
          <div className="text-center">
            <div className="text-sm font-semibold uppercase tracking-wider text-primary">Pricing FAQ</div>
            <h2 className="mt-3 text-4xl font-bold tracking-tight">Questions, answered.</h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-2xl border border-border bg-card p-5 shadow-soft">
                <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
                  {f.q}
                  <span className="ml-4 text-muted-foreground transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto mt-24 max-w-5xl px-6">
          <div className="ring-gradient rounded-3xl bg-card p-10 text-center shadow-elevated">
            {/* New workspaces start on the plan chosen at signup (no trial). */}
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Start GReviewPilot free today.</h2>
            <p className="mx-auto mt-3 max-w-xl text-muted-foreground">No credit card. Upgrade when you need more.</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/auth?mode=signup" className="rounded-lg bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition hover:-translate-y-0.5">Start free</Link>
              <Link href="/contact" className="rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted">Talk to sales</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
