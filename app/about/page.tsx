import type { Metadata } from "next";
import Link from "next/link";
import {
  Sparkles,
  Target,
  Users,
  Rocket,
  Shield,
  Heart,
  TrendingUp,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/site/navbar";
import { SiteFooter } from "@/components/site/footer";

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: "About GReviewPilot — Business Profile Management Platform",
  description:
    "GReviewPilot helps businesses and agencies manage Google Business Profiles, customer feedback, content and performance from one centralized workspace.",
  openGraph: {
    title: "About GReviewPilot",
    description:
      "Business profile management, customer feedback, content workflows and performance insights in one workspace.",
  },
};

const values = [
  {
    icon: Target,
    title: "Accuracy before claims",
    body: "We describe what the product does and leave out ranking promises, invented metrics and guarantees we cannot verify.",
  },
  {
    icon: Users,
    title: "Customer-obsessed",
    body: "Every feature starts with the day-to-day work of owners, agencies and teams managing real locations.",
  },
  {
    icon: Rocket,
    title: "Practical AI",
    body: "AI helps prepare responses and content where enabled. It never writes or submits customer reviews, and people approve what gets published.",
  },
  {
    icon: Shield,
    title: "Privacy by default",
    body: "Google credentials are encrypted at rest, workspaces are isolated, and our Privacy Policy explains what we access and how to disconnect.",
  },
  {
    icon: Heart,
    title: "Honest feedback",
    body: "Customers should have an equal opportunity to share genuine experiences. We do not filter by satisfaction or offer incentives for reviews.",
  },
  {
    icon: Zap,
    title: "Built for every location",
    body: "From one shop to a multi-location agency, the same workspace keeps business information and customer feedback manageable.",
  },
];

// Removed, pending substantiation:
//
//   - `stats`     — "12,400+ businesses served", "3.2M AI replies sent",
//                   "14 countries live", "4.9★ customer rating".
//   - `timeline`  — a 2023-2026 company history including a Series A and
//                   "₹120 Cr raised from operators at Razorpay, Flipkart and
//                   Zomato", plus merchant counts.
//   - `team`      — four named people with biographies.
//   - `investors` — Peak XV Partners, Blume Ventures, Kunal Shah,
//                   Naval Ravikant, Titan Capital, Nexus Venture Partners.
//
// The funding and investor entries named real firms and individuals as
// backers, which implies an endorsement. Restore any of this only from
// official company records, and for the team and investor lists only with
// the consent of the people named.
//
// What the platform does is documented in `values` below and on the
// homepage; none of that depended on these figures.

export default function AboutPage() {
  return (
    <div className="relative overflow-x-clip bg-background text-foreground">
      <Navbar />
      <main className="pt-32 pb-24">
        {/* Hero */}
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-mesh opacity-70" />
          <div className="mx-auto max-w-5xl px-6 text-center">
            <div className="mx-auto flex max-w-fit items-center gap-2 rounded-full border border-border bg-white/60 px-3 py-1 text-[12px] font-medium text-foreground/80 shadow-soft backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              About GReviewPilot
            </div>
            <h1 className="mt-6 text-5xl font-bold tracking-tight md:text-6xl">
              Manage your online presence{" "}
              <span className="text-gradient">with complete control</span>.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              At GReviewPilot, we believe managing your business&apos;s online
              presence should be simple, transparent and efficient. Our platform
              brings business profile management, customer feedback, content
              workflows and performance insights together in one centralized
              workspace.
            </p>
          </div>
        </section>

        {/* Mission */}
        <section className="mx-auto mt-24 grid max-w-6xl gap-10 px-6 md:grid-cols-2 md:items-center">
          <div>
            <div className="text-sm font-semibold uppercase tracking-wider text-primary">Our mission</div>
            <h2 className="mt-3 text-4xl font-bold tracking-tight">
              One workspace for business profiles, feedback and performance.
            </h2>
            <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground">
              We help businesses and agencies manage multiple locations,
              understand customer feedback and maintain consistent business
              information. Day-to-day profile management should not mean
              juggling separate tools for every location.
            </p>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              Our goal is to simplify business profile management through
              practical technology and intelligent tools. GReviewPilot is an
              independent third-party platform; it is not affiliated with or
              endorsed by Google.
            </p>
          </div>
          <div className="ring-gradient rounded-3xl bg-card p-8 shadow-elevated">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[image:var(--gradient-brand)] text-white shadow-glow">
                <TrendingUp className="h-6 w-6" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">What the platform handles</div>
                <div className="text-lg font-semibold">From one workspace</div>
              </div>
            </div>
            {/* Previously four outcome metrics ("+312% review volume",
                "3.8 → 4.7 rating", "+58% local pack visibility"). Replaced
                with the capabilities those numbers were attached to, which
                are verifiable in the product. */}
            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex justify-between border-b border-border/60 pb-2"><span className="text-muted-foreground">Business profiles</span><span className="font-semibold">Managed centrally</span></li>
              <li className="flex justify-between border-b border-border/60 pb-2"><span className="text-muted-foreground">Responses</span><span className="font-semibold">You review and approve</span></li>
              <li className="flex justify-between border-b border-border/60 pb-2"><span className="text-muted-foreground">Feedback</span><span className="font-semibold">Monitored by location</span></li>
              <li className="flex justify-between"><span className="text-muted-foreground">Performance</span><span className="font-semibold">Search and Maps insights</span></li>
            </ul>
          </div>
        </section>

        {/* Values */}
        <section className="mx-auto mt-24 max-w-6xl px-6">
          <div className="text-center">
            <div className="text-sm font-semibold uppercase tracking-wider text-primary">What we believe</div>
            <h2 className="mt-3 text-4xl font-bold tracking-tight">Six principles that shape every decision.</h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {values.map((v) => (
              <div key={v.title} className="ring-gradient rounded-2xl bg-card p-6 shadow-soft transition hover:-translate-y-1">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[image:var(--gradient-brand)] text-white shadow-glow">
                  <v.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">{v.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{v.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Timeline, Team and Investors sections removed.

            They presented an unsubstantiated company history (Series A,
            "₹120 Cr raised", merchant counts), four named team members with
            biographies, a headcount claim, and an investor wall naming real
            firms and individuals as backers.

            Restore only from official company records, and only with the
            consent of anyone named. The surrounding sections (hero, mission,
            values) stand on their own, so the page remains balanced. */}
        {/* CTA */}
        <section className="mx-auto mt-24 max-w-4xl px-6 text-center">
          <h2 className="text-4xl font-bold tracking-tight">Ready to simplify profile management?</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Tell us how many locations you manage and what you want to run from one workspace. We will help you get set up.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/contact" className="rounded-lg bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition hover:-translate-y-0.5">
              Get in touch
            </Link>
            <Link href="/pricing" className="rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted">
              See pricing
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
