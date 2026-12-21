"use client";
/**
 * Add / edit business, in three steps:
 *   1. Business  - logo, name, category, description, services
 *   2. Contact   - phone, default language, address, website
 *   3. Links     - Google review link, social links
 *
 * Create: Next / Back, with "Create business" on the last step.
 * Edit:   steps are tabs and "Save changes" is available on every step.
 * A server validation error jumps to the step that holds the field.
 */
import { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { reviewHubApi, type RvBusinessDto } from "@/lib/api/reviewHub";
import { ApiClientError } from "@/lib/fetcher";
import { LANGUAGES } from "@/lib/review-hub/constants";
import { isSocialPlatform, type SocialPlatform } from "@/lib/review-hub/social-platforms";
import { Field, Input, Select, Textarea } from "@/components/dashboard/field";
import { LogoInput } from "@/components/review-hub/logo-input";
import { SocialLinksEditor, type SocialRow } from "@/components/review-hub/social-links-editor";
import { Modal } from "@/components/review-hub/ui";
import { UpgradeLink, usePlanUsage } from "@/components/dashboard/plan-limit";

const STEPS = [
  { title: "Business", hint: "Name and what you offer" },
  { title: "Contact", hint: "Phone, language, address" },
  { title: "Links", hint: "Google review and social" },
] as const;

const BTN_BASE =
  "inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-60";
const BTN_PRIMARY = BTN_BASE + " bg-blue-600 text-white hover:bg-blue-700";
const BTN_GHOST = BTN_BASE + " border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";

/** Which step holds each server-side field. */
function stepOfField(field: string): number {
  if (field === "googleReviewUrl" || field.startsWith("socialLinks")) return 2;
  if (["phone", "defaultLanguage", "address", "website"].includes(field)) return 1;
  return 0;
}

export function BusinessFormDialog({
  open,
  business,
  onClose,
  onSaved,
}: {
  open: boolean;
  business: RvBusinessDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(business);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [servicesText, setServicesText] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [language, setLanguage] = useState("en");
  const [googleUrl, setGoogleUrl] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [socials, setSocials] = useState<SocialRow[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const plan = usePlanUsage();
  const socialLimit = plan.limitOf("socialConnections");
  const [urlState, setUrlState] = useState<{ checking: boolean; ok: boolean | null; reason: string | null }>({
    checking: false,
    ok: null,
    reason: null,
  });
  const reqId = useRef(0);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setErrors({});
    setUrlState({ checking: false, ok: null, reason: null });
    setName(business?.name ?? "");
    setCategory(business?.category ?? "");
    setDescription(business?.description ?? "");
    setServicesText((business?.services ?? []).join(", "));
    setAddress(business?.address ?? "");
    setPhone(business?.phone ?? "");
    setWebsite(business?.website ?? "");
    setLanguage(business?.defaultLanguage ?? "en");
    setGoogleUrl(business?.googleReviewUrl ?? "");
    setLogo(business?.logoUrl ?? null);
    setSocials(business?.socialLinks.map((l) => ({ ...l })) ?? []);
  }, [open, business]);

  // Live validation of the Google link (pure string check on the server; never fetched).
  useEffect(() => {
    if (!open) return;
    const v = googleUrl.trim();
    if (!v) {
      setUrlState({ checking: false, ok: null, reason: null });
      return;
    }
    const id = ++reqId.current;
    setUrlState((s) => ({ ...s, checking: true }));
    const t = setTimeout(async () => {
      try {
        const r = await reviewHubApi.businesses.validateUrl(v);
        if (id === reqId.current) setUrlState({ checking: false, ok: r.valid, reason: r.reason });
      } catch {
        if (id === reqId.current) setUrlState({ checking: false, ok: null, reason: null });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [googleUrl, open]);

  async function prefill() {
    try {
      const s = await reviewHubApi.businesses.fromSetup();
      setName((v) => v || s.name);
      setCategory((v) => v || s.category || "");
      setWebsite((v) => v || s.website || "");
      setPhone((v) => v || s.phone || "");
      setSocials((cur) => {
        const have = new Set(cur.map((r) => r.platform));
        const merged = [...cur, ...s.socialLinks.filter((l) => !have.has(l.platform))];
        // Never prefill past the plan's social link allowance.
        return typeof socialLimit === "number" ? merged.slice(0, Math.max(cur.length, socialLimit)) : merged;
      });
      toast.success("Filled from your workspace profile");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load profile");
    }
  }

  /** Client-side checks for a step. Returns true when the step may be left. */
  function validateStep(i: number): boolean {
    if (i === 0 && name.trim().length < 2) {
      setErrors((e) => ({ ...e, name: "Enter the business name" }));
      return false;
    }
    return true;
  }

  function goTo(target: number) {
    if (target === step) return;
    // Moving forward past step 1 needs a name; moving back is always allowed.
    if (target > step && step === 0 && !validateStep(0)) return;
    if (target > 0 && name.trim().length < 2) {
      setStep(0);
      validateStep(0);
      return;
    }
    setStep(target);
  }

  async function save() {
    if (!validateStep(0)) {
      setStep(0);
      return;
    }
    setSaving(true);
    setErrors({});
    const payload = {
      name: name.trim(),
      category: category.trim() || null,
      description: description.trim() || null,
      address: address.trim() || null,
      phone: phone.trim() || null,
      website: website.trim() || null,
      logoUrl: logo,
      defaultLanguage: language,
      googleReviewUrl: googleUrl.trim() || null,
      services: servicesText.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30),
      socialLinks: socials.filter((s) => s.url.trim()).map((s) => ({ platform: s.platform, url: s.url.trim() })),
    };
    try {
      if (business) await reviewHubApi.businesses.update(business.id, payload);
      else await reviewHubApi.businesses.create(payload);
      toast.success(business ? "Business updated" : "Business created");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const fields = err.fields ?? {};
        setErrors(fields);
        const keys = Object.keys(fields);
        if (keys.length) setStep(Math.min(...keys.map(stepOfField)));
        toast.error(err.message);
      } else {
        toast.error("Could not save the business");
      }
    } finally {
      setSaving(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Enter key: in create mode it moves to the next step until the last one.
    if (!isEdit && step < STEPS.length - 1) goTo(step + 1);
    else void save();
  }

  const socialErrors: Partial<Record<SocialPlatform, string>> = {};
  for (const [k, v] of Object.entries(errors)) {
    const p = k.startsWith("socialLinks.") ? k.slice("socialLinks.".length) : null;
    if (p && isSocialPlatform(p)) socialErrors[p] = v;
  }
  const stepHasError = (i: number) => Object.keys(errors).some((k) => stepOfField(k) === i);
  const isLast = step === STEPS.length - 1;

  return (
    <Modal open={open} onClose={onClose} title={business ? "Edit business" : "Add business"}>
      <form onSubmit={onSubmit} noValidate>
        {/* Stepper */}
        <ol className="mb-4 grid grid-cols-3 gap-1.5" aria-label="Steps">
          {STEPS.map((s, i) => {
            const active = i === step;
            const done = i < step;
            const bad = stepHasError(i);
            return (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={active ? "step" : undefined}
                  className={
                    "flex w-full items-center gap-1.5 rounded-md border px-2 py-1.5 text-left transition " +
                    (active
                      ? "border-blue-500 bg-blue-50"
                      : bad
                        ? "border-red-200 bg-red-50"
                        : "border-slate-200 bg-white hover:bg-slate-50")
                  }
                >
                  <span
                    className={
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold " +
                      (active ? "bg-blue-600 text-white" : bad ? "bg-red-500 text-white" : done ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-600")
                    }
                  >
                    {done && !bad ? <Check className="h-2.5 w-2.5" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={"block truncate text-[11px] font-semibold " + (active ? "text-blue-700" : "text-slate-700")}>
                      {s.title}
                    </span>
                    <span className="hidden truncate text-[10px] text-slate-400 sm:block">{s.hint}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="min-h-[248px] space-y-3">
          {step === 0 && (
            <>
              {!isEdit && (
                <button
                  type="button"
                  onClick={prefill}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Wand2 className="h-3 w-3" /> Fill from workspace profile
                </button>
              )}
              <Field compact label="Logo" hint="Shown on QR pages">
                <LogoInput name={name} value={logo} onChange={setLogo} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field compact label="Business name" required error={errors.name}>
                  <Input
                    compact
                    autoFocus
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name)
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.name;
                          return next;
                        });
                    }}
                    maxLength={160}
                    invalid={!!errors.name}
                  />
                </Field>
                <Field compact label="Category" error={errors.category}>
                  <Input compact value={category} onChange={(e) => setCategory(e.target.value)} maxLength={120} placeholder="Dental clinic" />
                </Field>
              </div>
              <Field compact label="Description" hint="Helps the AI write accurately" error={errors.description}>
                <Textarea compact rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
              </Field>
              <Field compact label="Services" hint="Comma separated · shown as highlights" error={errors.services}>
                <Input compact value={servicesText} onChange={(e) => setServicesText(e.target.value)} placeholder="Root canal, Cleaning, Braces" />
              </Field>
            </>
          )}

          {step === 1 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field compact label="Phone" error={errors.phone}>
                  <Input compact value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" />
                </Field>
                <Field compact label="Default language" hint="For review drafts" error={errors.defaultLanguage}>
                  <Select compact value={language} onChange={(e) => setLanguage(e.target.value)}>
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field compact label="Address" error={errors.address}>
                <Input compact value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
              </Field>
              <Field compact label="Website" error={errors.website}>
                <Input compact value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={500} placeholder="https://" inputMode="url" />
              </Field>
            </>
          )}

          {step === 2 && (
            <>
              <Field
                compact
                label="Google review link"
                hint="g.page/r/…/review or a Maps link"
                error={errors.googleReviewUrl || (urlState.ok === false ? (urlState.reason ?? undefined) : undefined)}
              >
                <div className="relative">
                  <Input
                    compact
                    value={googleUrl}
                    onChange={(e) => setGoogleUrl(e.target.value)}
                    invalid={!!errors.googleReviewUrl || urlState.ok === false}
                    placeholder="https://g.page/r/…/review"
                    inputMode="url"
                    className="pr-8"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                    {urlState.checking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                    ) : urlState.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : null}
                  </span>
                </div>
              </Field>
              <Field
                compact
                label="Social links"
                hint={
                  typeof socialLimit === "number"
                    ? `One per platform · up to ${socialLimit} on the ${plan.planName ?? "current"} plan`
                    : "One per platform"
                }
                // A platform error is already shown under its own row.
                error={Object.keys(socialErrors).length ? undefined : errors.socialLinks}
              >
                <SocialLinksEditor
                  rows={socials}
                  onChange={setSocials}
                  errors={socialErrors}
                  maxRows={socialLimit}
                  limitNote={
                    <span className="flex flex-wrap items-center gap-2 text-[11px] text-amber-800">
                      Your {plan.planName ?? "current"} plan allows {socialLimit} social links.
                      <UpgradeLink />
                    </span>
                  }
                />
              </Field>
            </>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] text-slate-400">
            Step {step + 1} of {STEPS.length}
          </span>
          <div className="ml-auto flex gap-2">
            {step > 0 ? (
              <button type="button" onClick={() => goTo(step - 1)} className={BTN_GHOST}>
                <ChevronLeft className="h-3.5 w-3.5" /> Back
              </button>
            ) : (
              <button type="button" onClick={onClose} className={BTN_GHOST}>
                Cancel
              </button>
            )}
            {!isLast && (
              <button type={isEdit ? "button" : "submit"} onClick={isEdit ? () => goTo(step + 1) : undefined} className={isEdit ? BTN_GHOST : BTN_PRIMARY}>
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
            {(isLast || isEdit) && (
              <button type="submit" disabled={saving} className={BTN_PRIMARY}>
                {saving ? "Saving…" : isEdit ? "Save changes" : "Create business"}
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
