"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { BUSINESS_GROWTH_PLAN } from "@/lib/plans";

const LOCATIONS = ["1 location", "2–5 locations", "6–20 locations", "20+ locations"] as const;

/**
 * Enrolment card for the managed Business Growth Plan. Submitting does not
 * create an account; the API emails the admin and the applicant.
 */
export function BusinessGrowthCard({ prominent = false }: { prominent?: boolean }) {
  const [open, setOpen] = useState(false);
  const plan = BUSINESS_GROWTH_PLAN;

  return (
    <>
      <div
        className={
          "relative flex h-full flex-col rounded-2xl border p-7 " +
          (prominent
            ? "border-primary/40 bg-card shadow-elevated"
            : "border-border bg-card shadow-soft")
        }
      >
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[image:var(--gradient-brand)] px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-white shadow-glow">
          Enrolment
        </span>
        <div className="text-sm font-medium text-muted-foreground">{plan.tag}</div>
        <div className="mt-1 text-2xl font-bold">{plan.name}</div>
        <p className="mt-2 text-sm text-muted-foreground">{plan.description}</p>
        <div className="mt-5 flex items-end gap-1">
          <div className="text-5xl font-bold tracking-tight">₹{plan.priceMonthly.toLocaleString("en-IN")}</div>
          <div className="mb-2 text-sm text-muted-foreground">/ month</div>
        </div>
        <div className="mt-1 text-xs text-muted-foreground">Billed monthly · GST extra</div>
        <ul className="mt-6 space-y-3 text-sm">
          {plan.features.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-muted-foreground">{plan.note}</p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-background transition hover:-translate-y-0.5"
        >
          Enrol now
        </button>
      </div>
      {open && <EnrolModal onClose={() => setOpen(false)} />}
    </>
  );
}

function EnrolModal({ onClose }: { onClose: () => void }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const form = new FormData(e.currentTarget);
    const acceptTerms = form.get("acceptTerms") === "on";
    if (!acceptTerms) {
      setFieldErrors({ acceptTerms: "Please accept the terms to enrol" });
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/pricing/business-growth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          email: String(form.get("email") ?? ""),
          phone: String(form.get("phone") ?? ""),
          businessName: String(form.get("businessName") ?? ""),
          city: String(form.get("city") ?? ""),
          locations: String(form.get("locations") ?? ""),
          website: String(form.get("website") ?? ""),
          acceptTerms: true,
          __hp: String(form.get("__hp") ?? ""),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const fields = json?.error?.fields as Record<string, string> | undefined;
        if (fields) setFieldErrors(fields);
        setError(json?.error?.message ?? "We could not send that. Please email contact.greviewpilot@gmail.com.");
        return;
      }
      setSent(true);
    } catch {
      setError("We could not reach the server. Please email contact.greviewpilot@gmail.com.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="bg-enrol-title">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-elevated">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="bg-enrol-title" className="text-lg font-semibold">Enrol in the Business Growth Plan</h2>
            <p className="mt-1 text-sm text-muted-foreground">₹1,499/month · GST extra. We email you a copy. Nothing is charged from this form.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        {sent ? (
          <p className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
            Received. We sent a copy to your email and to our team. Someone will contact you about the Business Growth Plan.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-5 grid gap-3">
            <Field label="Full name" name="name" required error={fieldErrors.name} />
            <Field label="Work email" name="email" type="email" required error={fieldErrors.email} />
            <Field label="Phone" name="phone" type="tel" required error={fieldErrors.phone} />
            <Field label="Business name" name="businessName" required error={fieldErrors.businessName} />
            <Field label="City" name="city" required error={fieldErrors.city} />
            <label className="text-sm">
              <span className="font-medium">Number of locations</span>
              <select name="locations" required className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring">
                <option value="">Select</option>
                {LOCATIONS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              {fieldErrors.locations && <span className="mt-1 block text-xs text-red-600">{fieldErrors.locations}</span>}
            </label>
            <Field label="Website (optional)" name="website" error={fieldErrors.website} />
            <label className="flex items-start gap-2 text-xs text-muted-foreground">
              <input name="acceptTerms" type="checkbox" className="mt-0.5" />
              <span>I understand that custom website work and GMB profile creation and optimisation are subject to terms and conditions, and that this form does not start a paid subscription.</span>
            </label>
            {fieldErrors.acceptTerms && <p className="text-xs text-red-600">{fieldErrors.acceptTerms}</p>}
            <input name="__hp" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
            {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={sending} className="inline-flex items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-background disabled:opacity-60">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {sending ? "Sending…" : "Submit enrolment"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  error,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  error?: string;
}) {
  return (
    <label className="text-sm">
      <span className="font-medium">{label}</span>
      <input name={name} type={type} required={required} className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring" />
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}
