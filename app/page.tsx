"use client";

/**
 * Public homepage.
 *
 * This page is read by Google's OAuth verification reviewers alongside
 * `/privacy` and the consent screen, so every sentence here has to be
 * something the codebase can back up. Two categories were removed wholesale:
 *
 * 1. Features with no implementing code — local SEO grid rank tracking,
 *    SMS campaigns, SSO/SAML, custom model fine-tuning, and auto-publishing
 *    replies. `AUTO_SEND` only marks a draft APPROVED; nothing dispatches it,
 *    so "autopilot" and "automate reviews" described a product that does not
 *    exist.
 *
 * 2. Wording that reads as review manipulation. Google's Maps content policy
 *    prohibits soliciting content that is not a genuine experience and
 *    filtering customers by sentiment before showing a review link. Copy that
 *    advertised routing unhappy customers away from Google, or "automating"
 *    reviews, invites exactly that reading. Review invitations are described
 *    plainly instead: a link and a QR code that go to your Google review page.
 *
 * Reply drafting is also no longer called AI. The live producer is
 * `composeDeterministicReply` in `src/server/ai/deterministicReply.ts` —
 * `registerReplyProducer` is never called — so drafts come from the tone and
 * phrasing rules a business configures, not from a model. Gemini is used for
 * sentiment, report narratives, competitor commentary and generated site and
 * post copy; that is stated once, plainly, with a pointer to the policy.
 */

import {
  ArrowRight,
  QrCode,
  MessageSquare,
  BarChart3,
  ShieldCheck,
  Globe,
  Check,
  Minus,
  Plus,
  Lock,
  Cpu,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Navbar } from "@/components/site/navbar";
import { SiteFooter } from "@/components/site/footer";
import { InteractiveGrid } from "@/components/site/interactive-grid";
import { SUBSCRIPTION_PLANS } from "@/lib/plans";
import { BusinessGrowthCard } from "@/components/site/business-growth-card";
import {
  HeroDashboard,
  FEATURES,
  FeatureCard,
  GradientButton,
  SectionEyebrow,
  Reveal,
  CheckList,
} from "@/components/site/hero-parts";

export default function Landing() {
  return (
    <div className="relative overflow-x-clip bg-background text-foreground">
      <Navbar />
      <main>
        <Hero />
        <LogoCloud />
        <Capabilities />
        <Features />
        <DashboardShowcase />
        <HowItWorks />
        <Pricing />
        <SecurityAndControl />
        <FAQ />
        <FinalCTA />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ------------------------------ HERO ------------------------------ */

function Hero() {
  return (
    <section className="relative isolate pt-36 pb-24">
      {/* animated background */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-mesh opacity-40" />
        <div className="absolute -top-24 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-primary/10 blur-[140px] animate-blob" />
        <div className="absolute top-32 right-10 h-72 w-72 rounded-full bg-secondary/10 blur-[120px] animate-blob [animation-delay:2s]" />
        <div className="absolute bottom-10 left-10 h-64 w-64 rounded-full bg-accent/10 blur-[120px] animate-blob [animation-delay:4s]" />
        <div className="absolute bg-noise inset-0 opacity-[0.08] mix-blend-overlay" />
      </div>
      {/* interactive animated grid */}
      <InteractiveGrid className="-z-10" cell={56} pulseCount={32} />

      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          {/* Was a "GReviewPilot 2.0 — AI Business Coach" launch badge with a
              trailing arrow that linked nowhere. A version number nobody can
              check, on a fake link, is a bad first impression for a reviewer. */}
          <div className="mx-auto flex max-w-fit items-center gap-2 rounded-full border border-border bg-white/60 px-3 py-1 text-[12px] font-medium text-foreground/80 shadow-soft backdrop-blur">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[image:var(--gradient-brand)]">
              <ShieldCheck className="h-3 w-3 text-white" />
            </span>
            Google Business Profile management, in one workspace
          </div>
        </Reveal>

        <Reveal delay={80}>
          <h1 className="mt-8 text-center text-[44px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-6xl md:text-7xl">
            One Platform.
            <br />
            Every Business Profile.
            <br />
            <span className="text-gradient animate-gradient-x bg-clip-text">
              Complete Control.
            </span>
          </h1>
        </Reveal>

        <Reveal delay={160}>
          <p className="mx-auto mt-6 max-w-2xl text-center text-[16px] leading-relaxed text-muted-foreground sm:text-[17px]">
            Take control of your business&apos;s online presence. Manage multiple
            Google Business Profiles, monitor customer feedback, create
            engaging business updates and track performance from a single
            intelligent dashboard.
          </p>
        </Reveal>

        <Reveal delay={240}>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <GradientButton href="/auth?mode=signup">
              Get Started <ArrowRight className="h-4 w-4" />
            </GradientButton>
            <GradientButton href="#features" variant="outline">
              Explore Features
            </GradientButton>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-success" /> No credit card on
              the Free plan
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-success" /> You approve every
              response
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-success" /> Disconnect from
              Google anytime
            </span>
          </div>
        </Reveal>

        <div className="mt-16">
          <Reveal delay={300}>
            <HeroDashboard />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- LOGO CLOUD --------------------------- */

// Industry categories, not customer names. The previous list read as a
// customer logo wall, which implied client relationships we cannot evidence.
const LOGOS = [
  "Cafés",
  "Salons & Spas",
  "Dental",
  "Clinics",
  "Automotive",
  "Fitness",
  "Retail",
  "Hospitality",
];

function LogoCloud() {
  return (
    <section className="relative py-14">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <p className="text-center text-[12.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Built for local & multi-location businesses
          </p>
        </Reveal>
        <div className="relative mt-8 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-background to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-background to-transparent z-10" />
          <div className="flex gap-14 [animation:marquee_28s_linear_infinite]">
            {[...LOGOS, ...LOGOS].map((l, i) => (
              <span
                key={i}
                className="whitespace-nowrap text-[22px] font-semibold tracking-tight text-muted-foreground/60 grayscale transition hover:grayscale-0 hover:text-foreground"
              >
                {l}
              </span>
            ))}
          </div>
          <style>{`@keyframes marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- CAPABILITIES ------------------------- */

/**
 * Capability strip.
 *
 * Originally four count-up outcome metrics ("4.8 average rating lift",
 * "5.2× more reviews with QR", "12s median AI reply time", "38% local rank
 * improvement"). None could be substantiated and there is no honest numeric
 * substitute, so this states what the platform does instead. The count-up
 * `Metric` component was removed with them; it had no other call site.
 */
function Capabilities() {
  const items = [
    {
      label: "Business profiles",
      desc: "Manage locations, business information and opening hours centrally.",
    },
    {
      label: "Customer feedback",
      desc: "Monitor reviews, prepare responses and approve every publish.",
    },
    {
      label: "Performance insights",
      desc: "Search and Maps visibility, calls, clicks and direction requests.",
    },
    {
      label: "Content and invitations",
      desc: "Publish business updates and give every customer a neutral feedback link.",
    },
  ];
  return (
    <section id="product" className="relative py-20">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <p className="mx-auto max-w-3xl text-center text-[16px] leading-relaxed text-muted-foreground">
            Everything your business needs to manage its online presence,
            monitor customer feedback and understand business performance —
            all from one centralized platform.
          </p>
        </Reveal>
        <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
          {items.map((it) => (
            <div
              key={it.label}
              className="relative rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur"
            >
              <div className="text-[17px] font-semibold tracking-tight text-gradient">
                {it.label}
              </div>
              <div className="mt-1.5 text-[13px] text-muted-foreground">{it.desc}</div>
            </div>
          ))}
        </div>
        <Reveal>
          <p className="mx-auto mt-8 max-w-3xl text-center text-[14px] leading-relaxed text-muted-foreground">
            GReviewPilot is a business profile management platform designed to
            help businesses and agencies manage multiple locations, monitor
            customer feedback, prepare professional responses, maintain
            business information and understand their online performance.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/* --------------------------- FEATURES ----------------------------- */

function Features() {
  return (
    <section id="features" className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <div className="flex flex-col items-center text-center">
            <SectionEyebrow>What you get</SectionEyebrow>
            <h2 className="mt-4 max-w-2xl text-[34px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
              Everything you need to manage your{" "}
              <span className="text-gradient">business profiles</span>.
            </h2>
            <p className="mt-4 max-w-xl text-[15.5px] text-muted-foreground">
              Built for owners, agencies, and teams looking after one location
              or many.
            </p>
          </div>
        </Reveal>

        <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 60}>
              <FeatureCard {...f} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------- DASHBOARD SHOWCASE / SPLIT ------------------ */

function DashboardShowcase() {
  const rows = [
    {
      icon: MessageSquare,
      title: "Response workspace",
      desc: "Prepare a response to each review, edit it, and publish it to Google when you approve. AI assistance is used where enabled; otherwise drafts follow your own tone and rules.",
    },
    {
      icon: BarChart3,
      title: "Reports you can act on",
      desc: "Profile performance, rating trends and recurring feedback themes over the period you choose, with location-level reporting.",
    },
    {
      icon: QrCode,
      // Was "QR & SMS Campaigns" and described routing unhappy customers away
      // from Google. There is no SMS provider in the codebase, and sentiment
      // filtering before a review link is against Google's Maps content policy.
      title: "Customer feedback invitations",
      desc: "Review Hub QR codes open a neutral feedback page where customers write and submit their own experience. No rating filter, no incentive, and no review written for them.",
    },
    {
      icon: Globe,
      title: "Business content and websites",
      desc: "Create and schedule Business Profile posts, manage photos and media, and give each location a simple website on your own domain.",
    },
  ];
  return (
    <section id="dashboard" className="relative py-24">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-mesh opacity-60" />
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <SectionEyebrow>Inside the dashboard</SectionEyebrow>
            <h2 className="mt-4 text-[34px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
              A single view of your{" "}
              <span className="text-gradient">online presence</span>.
            </h2>
            <p className="mt-4 max-w-lg text-[15.5px] text-muted-foreground">
              Business information, customer feedback, content and profile
              performance for every location you connect — without keeping six
              Google Business Profile tabs open.
            </p>
            <div className="mt-8 space-y-6">
              {rows.map((r) => (
                <div key={r.title} className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background shadow-soft">
                    <r.icon className="h-4.5 w-4.5 text-primary" />
                  </div>
                  <div>
                    <div className="font-semibold">{r.title}</div>
                    <p className="mt-1 text-[13.5px] text-muted-foreground">
                      {r.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={120}>
            <HeroDashboard />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- HOW IT WORKS ------------------------- */

function HowItWorks() {
  const steps = [
    {
      k: "01",
      title: "Connect your Google Business Profile",
      desc: "Sign in with Google and grant access. We import the locations you are authorized to manage. We never ask for your Google password.",
    },
    {
      k: "02",
      title: "Set up your locations",
      desc: "Confirm business information, opening hours and categories, and choose how you want responses to sound.",
    },
    {
      k: "03",
      title: "Manage feedback and content",
      desc: "Monitor customer feedback, prepare and approve responses, publish business updates, and share neutral feedback invitations.",
    },
    {
      k: "04",
      title: "Track performance",
      desc: "Follow Search and Maps visibility, calls, website clicks and customer feedback trends across your locations.",
    },
  ];
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <div className="flex flex-col items-center text-center">
            <SectionEyebrow>How it works</SectionEyebrow>
            <h2 className="mt-4 max-w-2xl text-[34px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
              Four steps to <span className="text-gradient">get going</span>.
            </h2>
          </div>
        </Reveal>
        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <Reveal key={s.k} delay={i * 80}>
              <div className="group relative h-full rounded-2xl border border-border/80 bg-background/80 p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-glow">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {s.k}
                </div>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- TESTIMONIALS ------------------------- */

// Removed: this section carried three attributed customer testimonials
// (named individuals, named businesses, and outcome figures such as
// "+38% new customers" and "4x review volume") that cannot be
// substantiated. Restore it only with real, documented customer quotes
// and written permission to publish them.

/* --------------------------- PRICING ------------------------------ */

/**
 * Plan cards read straight from `SUBSCRIPTION_PLANS`, the same catalog the
 * in-app upgrade modal uses.
 *
 * They used to be a second hardcoded list, and it had drifted: the homepage
 * advertised Starter at ₹1,999/mo with "unlimited AI reply drafts" while the
 * code prices Starter at Free with a 50-draft monthly cap, and `/pricing`
 * showed a third set of numbers. All three CTAs were also dead `#` links.
 * Sharing one source makes that class of contradiction impossible.
 *
 * All plans are monthly. There is no annual billing implementation, so no
 * page advertises yearly prices or discounts.
 */
function Pricing() {
  return (
    <section id="pricing" className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <div className="flex flex-col items-center text-center">
            <SectionEyebrow>Pricing</SectionEyebrow>
            <h2 className="mt-4 max-w-2xl text-[34px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
              Start free. <span className="text-gradient">Upgrade when it pays.</span>
            </h2>
            <p className="mt-4 max-w-xl text-[15.5px] text-muted-foreground">
              Pick a plan when you sign up. The Free plan needs no card.
              The Business Growth Plan is enrolment only. Prices are exclusive of GST.
            </p>
          </div>
        </Reveal>

        <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {SUBSCRIPTION_PLANS.map((t, i) => (
            <Reveal key={t.id} delay={i * 80}>
              <div
                className={
                  "relative flex h-full flex-col rounded-2xl border p-7 transition-all hover:-translate-y-1 " +
                  (t.popular
                    ? "border-transparent bg-foreground text-background shadow-elevated"
                    : "border-border bg-background hover:shadow-elevated")
                }
              >
                {t.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[image:var(--gradient-brand)] px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-white shadow-glow">
                    Most popular
                  </div>
                )}
                <div className="text-[14px] font-semibold">{t.name}</div>
                <div
                  className={
                    "mt-1 text-[13px] " +
                    (t.popular ? "text-background/70" : "text-muted-foreground")
                  }
                >
                  {t.blurb}
                </div>
                <div className="mt-6 text-[38px] font-semibold tracking-tight">
                  {t.priceLabel}
                </div>
                <div className="mt-6 space-y-2.5">
                  {t.features.map((f) => (
                    <div key={f} className="flex items-start gap-2 text-[13.5px]">
                      <Check
                        className={
                          "mt-0.5 h-4 w-4 shrink-0 " +
                          (t.popular ? "text-secondary" : "text-primary")
                        }
                      />
                      <span
                        className={
                          t.popular ? "text-background/90" : "text-foreground/85"
                        }
                      >
                        {f}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-auto pt-8">
                  <Link
                    href={`/auth?mode=signup&plan=${t.id}`}
                    className={
                      "inline-flex w-full items-center justify-center gap-1 rounded-xl px-4 py-2.5 text-[13.5px] font-semibold transition " +
                      (t.popular
                        ? "bg-background text-foreground hover:-translate-y-0.5"
                        : "bg-foreground text-background hover:-translate-y-0.5")
                    }
                  >
                    Get started
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </Reveal>
          ))}
          <Reveal delay={240}>
            <BusinessGrowthCard />
          </Reveal>
        </div>

        <div className="mt-8 text-center">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-primary hover:underline"
          >
            Compare plans and limits
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------- SECURITY AND CONTROL ---------------------- */

function SecurityAndControl() {
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-foreground p-10 text-background md:p-14">
          <div className="pointer-events-none absolute -top-24 -left-16 h-96 w-96 rounded-full bg-primary/40 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-10 h-96 w-96 rounded-full bg-accent/40 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.05]" />

          <div className="relative grid gap-10 md:grid-cols-2 md:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11.5px] font-medium text-background/80 backdrop-blur">
                <ShieldCheck className="h-3.5 w-3.5" />
                Security and control
              </div>
              <h3 className="mt-4 text-[32px] font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
                You keep control of the connection.
              </h3>
              <p className="mt-4 max-w-md text-[14.5px] text-background/70">
                Workspaces are isolated from each other, the Google tokens we
                store are encrypted at rest, privileged actions are written to
                an audit log, and disconnecting inside GReviewPilot also revokes
                our access with Google.
              </p>
              <div className="mt-8 grid grid-cols-2 gap-4">
                {[
                  // "SSO-ready workspaces" was here. There is no SAML or IdP
                  // code anywhere in the repo, and a security claim is the
                  // worst place to be optimistic.
                  { icon: Lock, label: "Encrypted Google tokens" },
                  { icon: ShieldCheck, label: "Isolated workspaces" },
                  { icon: Users, label: "Role-based access & audit logs" },
                  { icon: Cpu, label: "AI use set out in our Privacy Policy" },
                ].map((it) => (
                  <div
                    key={it.label}
                    className="flex items-center gap-2 text-[13px] text-background/85"
                  >
                    <it.icon className="h-4 w-4 shrink-0 text-secondary" />
                    {it.label}
                  </div>
                ))}
              </div>
            </div>
            <div className="glass-dark rounded-2xl p-6">
              <div className="text-[12.5px] font-semibold uppercase tracking-wider text-background/60">
                On the Scale plan
              </div>
              <div className="mt-4">
                <CheckListDark
                  items={[
                    "Up to 4 Google Business Profile connections",
                    "Unlimited AI-assisted response drafts",
                    "Unlimited team members with role-based access",
                    "Custom domains with HTTPS included",
                    "Onboarding help from the team",
                  ]}
                />
              </div>
              {/* Was href="#demo", an anchor to a section that does not exist. */}
              <Link
                href="/contact"
                className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-background px-4 py-3 text-[14px] font-semibold text-foreground transition hover:-translate-y-0.5"
              >
                Talk to us <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CheckListDark({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i} className="flex items-start gap-2 text-[13.5px] text-background/90">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
          {i}
        </li>
      ))}
    </ul>
  );
}

/* --------------------------- FAQ ---------------------------------- */

/**
 * These answers double as the plain-language version of what the OAuth
 * consent screen asks for. A reviewer who reads the homepage FAQ and then
 * `/privacy` should find the same story in both places.
 */
const FAQS = [
  {
    q: "What is GReviewPilot?",
    a: "GReviewPilot is an independent business profile management platform. It brings Google Business Profile locations, business information, customer feedback, response drafting, posts and performance reporting into one workspace for businesses and agencies.",
  },
  {
    q: "Can I manage multiple Google Business Profiles?",
    a: "Yes. You can connect the Google accounts and Business Profiles you are authorized to manage and work with their locations from one workspace. Plan limits apply to the number of connected profiles.",
  },
  {
    q: "How do I connect my Google Business Profile?",
    a: "Choose Connect Google Business Profile, sign in on Google's own consent screen, and approve the requested access. GReviewPilot never asks for your Google password. You can disconnect later from the dashboard or from your Google Account permissions.",
  },
  {
    q: "Can I manage multiple business locations?",
    a: "Yes. Connected locations appear in one workspace, where you can maintain business details and opening hours, monitor customer feedback, manage content and compare performance by location.",
  },
  {
    q: "Can GReviewPilot help me respond to customer reviews?",
    a: "Yes. The response assistant prepares a suggested reply from your configured tone and rules, using AI assistance where a provider is enabled. You review, edit and approve the response. Where publishing is supported, it is sent to Google only after your publish action and with the permissions on your connected account.",
  },
  {
    q: "Does GReviewPilot generate customer reviews?",
    a: "GReviewPilot does not submit reviews on a customer's behalf, and our Review Hub feedback flow asks customers to write and submit their own experiences. We are removing AI-drafted review text and rating-based routing from our older review-funnel feature because they do not meet Google's content policies or our own standards. We will not describe that legacy workflow as compliant.",
  },
  {
    q: "Can customers submit feedback through QR codes?",
    a: "Yes. A Review Hub QR code opens a neutral feedback page where the customer writes their own feedback. Every customer sees the same experience regardless of rating, and the customer decides whether and where to post publicly. No incentive is offered and nothing is submitted automatically.",
  },
  {
    q: "Does GReviewPilot automatically publish AI-generated responses?",
    a: "No. A response is published only when someone on your team takes the publish action. There is no background job that creates or posts new owner responses on its own. If a publish attempt fails, we retry the response you already approved; no new content is created.",
  },
  {
    q: "Can I disconnect my Google account?",
    a: "Yes. Use Dashboard, then Integrations, then Google, and choose Disconnect. We revoke the stored grant with Google and delete the stored connection tokens. You can also remove access from your Google Account permissions page.",
  },
  {
    q: "Is GReviewPilot an official Google product?",
    a: "No. GReviewPilot is an independent third-party platform and is not affiliated with, endorsed by or sponsored by Google LLC. Google and Google Business Profile are trademarks of Google LLC. See our third-party disclosure for details.",
  },
  {
    q: "Can agencies manage multiple clients?",
    a: "Yes. Agencies can manage the client profiles they are authorized to manage, with separate workspaces, location assignments and role-based access. We do not share one client's Business Profile data with other customers.",
  },
  {
    q: "How is my Google data handled?",
    a: "We use Google data only to provide the features described in the product and disclose the details in our Privacy Policy. OAuth tokens are encrypted, AI providers used for disclosed features are listed there, and you can disconnect Google or request deletion. We do not sell Google user data or use it for advertising.",
  },
  {
    q: "Does GReviewPilot guarantee better Google rankings?",
    a: "No. GReviewPilot does not guarantee rankings, ratings, review counts or business outcomes. Google controls how profiles appear in Search and Maps, and no third-party tool can promise a particular placement.",
  },
  {
    q: "What happens if Google changes its API?",
    a: "Google may change, restrict or discontinue API access. If that happens, affected features may be delayed, changed or unavailable. We will update the product and our documentation, but we cannot guarantee continued access to Google services.",
  },
];

function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="relative py-24">
      <div className="mx-auto max-w-4xl px-6">
        <Reveal>
          <div className="flex flex-col items-center text-center">
            <SectionEyebrow>FAQ</SectionEyebrow>
            <h2 className="mt-4 text-[34px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
              Frequently asked questions.
            </h2>
          </div>
        </Reveal>
        <div className="mt-14 space-y-3">
          {FAQS.map((f, i) => (
            <Reveal key={f.q} delay={i * 50}>
              <div className="rounded-2xl border border-border bg-background p-5 shadow-soft transition hover:border-foreground/20">
                <button
                  onClick={() => setOpen(open === i ? null : i)}
                  aria-expanded={open === i}
                  className="flex w-full items-center justify-between gap-4 text-left text-[16px] font-semibold"
                >
                  {f.q}
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
                    {open === i ? (
                      <Minus className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                  </div>
                </button>
                {open === i && (
                  <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
                    {f.a}
                  </p>
                )}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- FINAL CTA ---------------------------- */

function FinalCTA() {
  return (
    <section className="relative py-28">
      <div className="mx-auto max-w-7xl px-6">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-b from-surface via-background to-background p-10 sm:p-16">
          <div className="pointer-events-none absolute inset-0 bg-mesh opacity-50" />
          <div className="relative flex flex-col items-center text-center">
            <SectionEyebrow>Get started</SectionEyebrow>
            <h2 className="mt-5 max-w-3xl text-[36px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-6xl">
              One platform for every location.
              <br />
              <span className="text-gradient">Complete control.</span>
            </h2>
            <p className="mt-5 max-w-xl text-[15.5px] text-muted-foreground">
              Connect your Google Business Profile, manage your business
              information and customer feedback, and see how each location
              performs.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <GradientButton href="/auth?mode=signup">
                Get Started <ArrowRight className="h-4 w-4" />
              </GradientButton>
              <GradientButton href="#features" variant="outline">
                Explore Features
              </GradientButton>
            </div>
            <div className="mt-8 max-w-md text-left">
              <CheckList
                items={[
                  "Free plan, no credit card",
                  "Manage the profiles you are authorized to manage",
                  "Disconnect from Google whenever you want",
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
