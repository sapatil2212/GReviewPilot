"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { reviewHubApi, type RvBusinessDto } from "@/lib/api/reviewHub";
import { ApiClientError } from "@/lib/fetcher";
import { PLACEMENTS } from "@/lib/review-hub/constants";
import { Field, Input, Select } from "@/components/dashboard/field";
import { GhostButton, Modal, PrimaryButton, Toggle } from "@/components/review-hub/ui";

export function CreateReviewQrDialog({
  open,
  businesses,
  onClose,
  onCreated,
}: {
  open: boolean;
  businesses: RvBusinessDto[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const eligible = useMemo(() => businesses.filter((b) => b.googleReviewUrl), [businesses]);
  const [businessId, setBusinessId] = useState("");
  const [label, setLabel] = useState("");
  const [placement, setPlacement] = useState("");
  const [fg, setFg] = useState("#0f172a");
  const [bg, setBg] = useState("#ffffff");
  const [includeLogo, setIncludeLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const business = eligible.find((b) => b.id === businessId) ?? null;
  const hasLogo = Boolean(business?.logoUrl);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setLabel("");
    setPlacement("");
    setFg("#0f172a");
    setBg("#ffffff");
    setIncludeLogo(false);
    setBusinessId(eligible[0]?.id ?? "");
  }, [open, eligible]);

  useEffect(() => {
    if (!hasLogo) setIncludeLogo(false);
  }, [hasLogo]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    setErrors({});
    try {
      await reviewHubApi.reviewQr.create({
        businessId: business.id,
        label: label.trim(),
        placement: placement || null,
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

  return (
    <Modal open={open} onClose={onClose} title="New review QR">
      {eligible.length === 0 ? (
        <p className="text-sm text-slate-600">
          None of your businesses has a Google review link yet.{" "}
          <Link href="/dashboard/review/businesses" className="font-semibold text-blue-600 underline">
            Add one
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="Business" required error={errors.businessId}>
            <Select value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
              {eligible.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="QR name" required hint="Only you see this" error={errors.label}>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={160} placeholder="Reception desk" invalid={!!errors.label} />
          </Field>
          <Field label="Where will you place it?" error={errors.placement}>
            <Select value={placement} onChange={(e) => setPlacement(e.target.value)}>
              <option value="">Not specified</option>
              {PLACEMENTS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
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
            reason="This business has no logo."
          />
          <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Every customer sees the same review page and the same Google link, whatever rating they give.
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <GhostButton type="button" onClick={onClose}>
              Cancel
            </GhostButton>
            <PrimaryButton type="submit" disabled={saving || !business || label.trim().length < 2}>
              {saving ? "Creating…" : "Create QR"}
            </PrimaryButton>
          </div>
        </form>
      )}
    </Modal>
  );
}