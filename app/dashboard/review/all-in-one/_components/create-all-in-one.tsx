"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { reviewHubApi, type RvBusinessDto } from "@/lib/api/reviewHub";
import { ApiClientError } from "@/lib/fetcher";
import { Field, Input, Select } from "@/components/dashboard/field";
import { HubView } from "@/components/review-hub/hub-view";
import { GhostButton, Modal, PrimaryButton, Toggle } from "@/components/review-hub/ui";

const FIX = "/dashboard/review/businesses";

export function CreateAllInOneDialog({
  open,
  businesses,
  bookingAvailable,
  onClose,
  onCreated,
}: {
  open: boolean;
  businesses: RvBusinessDto[];
  bookingAvailable: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [businessId, setBusinessId] = useState("");
  const [label, setLabel] = useState("");
  const [showBooking, setShowBooking] = useState(false);
  const [showReview, setShowReview] = useState(true);
  const [showSocial, setShowSocial] = useState(true);
  const [fg, setFg] = useState("#0f172a");
  const [bg, setBg] = useState("#ffffff");
  const [includeLogo, setIncludeLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const business = useMemo(() => businesses.find((b) => b.id === businessId) ?? null, [businesses, businessId]);
  const hasGoogle = Boolean(business?.googleReviewUrl);
  const hasSocial = (business?.socialLinks.length ?? 0) > 0;
  const hasLogo = Boolean(business?.logoUrl);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setLabel("");
    setFg("#0f172a");
    setBg("#ffffff");
    setIncludeLogo(false);
    setBusinessId(businesses[0]?.id ?? "");
  }, [open, businesses]);

  // Keep toggles consistent with what the chosen business can actually show.
  useEffect(() => {
    setShowReview(hasGoogle);
    setShowSocial(hasSocial);
    setShowBooking(false);
    if (!hasLogo) setIncludeLogo(false);
  }, [businessId, hasGoogle, hasSocial, hasLogo]);

  const anyOn = (showBooking && bookingAvailable) || (showReview && hasGoogle) || (showSocial && hasSocial);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    setErrors({});
    try {
      await reviewHubApi.allInOne.create({
        businessId: business.id,
        label: label.trim(),
        showBooking: showBooking && bookingAvailable,
        showReview: showReview && hasGoogle,
        showSocial: showSocial && hasSocial,
        fgColor: fg,
        bgColor: bg,
        includeLogo: includeLogo && hasLogo,
      });
      toast.success("QR code created");
      onCreated();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields ?? {});
        toast.error(err.message);
      } else toast.error("Could not create the QR code");
    } finally {
      setSaving(false);
    }
  }

  const preview = {
    business: {
      name: business?.name ?? "Your business",
      category: business?.category ?? null,
      logoUrl: business?.logoUrl ?? null,
    },
    bookingUrl: showBooking && bookingAvailable ? "#" : null,
    reviewUrl: showReview && hasGoogle ? "#" : null,
    socialLinks: showSocial && hasSocial ? (business?.socialLinks ?? []) : [],
  };

  return (
    <Modal open={open} onClose={onClose} title="New all-in-one QR" wide>
      <div className="grid gap-5 md:grid-cols-[1fr_260px]">
        <form onSubmit={submit} className="space-y-3">
          <Field label="Business" required error={errors.businessId}>
            <Select value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="QR name" required hint="Only you see this" error={errors.label}>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={160} placeholder="Reception counter" invalid={!!errors.label} />
          </Field>

          <div className="space-y-2">
            <Toggle
              label="Book appointment"
              checked={showBooking}
              onChange={setShowBooking}
              disabled={!bookingAvailable}
              reason="No public booking page is available yet."
            />
            <Toggle
              label="Leave a Google review"
              checked={showReview}
              onChange={setShowReview}
              disabled={!hasGoogle}
              reason={
                <>
                  This business has no Google review link.{" "}
                  <Link href={FIX} className="font-semibold underline">
                    Add it
                  </Link>
                </>
              }
            >
              {errors.showReview && <p className="mt-1.5 text-xs text-red-600">{errors.showReview}</p>}
            </Toggle>
            <Toggle
              label="Follow us (social links)"
              checked={showSocial}
              onChange={setShowSocial}
              disabled={!hasSocial}
              reason={
                <>
                  This business has no social links.{" "}
                  <Link href={FIX} className="font-semibold underline">
                    Add them
                  </Link>
                </>
              }
            >
              {errors.showSocial && <p className="mt-1.5 text-xs text-red-600">{errors.showSocial}</p>}
            </Toggle>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="QR colour">
              <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} aria-label="QR colour" className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white p-1" />
            </Field>
            <Field label="Background">
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} aria-label="Background colour" className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white p-1" />
            </Field>
          </div>

          <Toggle
            label="Include logo (SVG and poster)"
            checked={includeLogo}
            onChange={setIncludeLogo}
            disabled={!hasLogo}
            reason={
              <>
                This business has no logo.{" "}
                <Link href={FIX} className="font-semibold underline">
                  Upload one
                </Link>
              </>
            }
          />

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <GhostButton type="button" onClick={onClose}>
              Cancel
            </GhostButton>
            <PrimaryButton type="submit" disabled={saving || !business || !anyOn || label.trim().length < 2}>
              {saving ? "Creating…" : "Create QR"}
            </PrimaryButton>
          </div>
        </form>

        <div aria-label="Preview of the page customers will see" className="hidden md:block">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Preview</p>
          <div className="h-[460px] overflow-hidden rounded-2xl border border-slate-200">
            <div style={{ transform: "scale(0.62)", transformOrigin: "top left", width: "161%", height: "161%" }}>
              <HubView data={preview} preview />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}