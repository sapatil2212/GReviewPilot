"use client";
/**
 * /dashboard/review/qr-codes: review-only QR codes. Scanning one opens the
 * AI-assisted review flow at /rv/<token>.
 */
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, ScanQrCode } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { useApi } from "@/lib/api/useApi";
import { reviewHubApi, type RvReviewQrDto } from "@/lib/api/reviewHub";
import { PLACEMENTS } from "@/lib/review-hub/constants";
import { QrCard } from "@/components/review-hub/qr-card";
import { copyText, printPoster, shareLink } from "@/components/review-hub/qr-actions";
import { ErrorPanel, ListSkeleton, PrimaryButton } from "@/components/review-hub/ui";
import { CreateReviewQrDialog } from "./_components/create-review-qr";
import { PlanLimitNotice, usePlanUsage } from "@/components/dashboard/plan-limit";

export default function ReviewQrCodesPage() {
  const list = useApi(() => reviewHubApi.reviewQr.list(), []);
  const businesses = useApi(() => reviewHubApi.businesses.list(), []);
  const [createOpen, setCreateOpen] = useState(false);
  const plan = usePlanUsage();
  const qrLimitReached = plan.atLimit("qrCodes");
  const [toDelete, setToDelete] = useState<RvReviewQrDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeBusinesses = (businesses.data ?? []).filter((b) => b.status === "active");

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await reviewHubApi.reviewQr.remove(toDelete.id);
      toast.success("QR code deleted");
      await list.refresh();
      void plan.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

  const newButton = (
    <PrimaryButton
      disabled={qrLimitReached}
      title={qrLimitReached ? "QR code limit reached for your plan" : undefined}
      onClick={() => {
        if (activeBusinesses.length === 0) toast.error("Add a business first.");
        else setCreateOpen(true);
      }}
    >
      <Plus className="h-3.5 w-3.5" /> New QR
    </PrimaryButton>
  );

  return (
    <>
      <PageHeader
        title="Review QR Codes"
        description="Customers scan, describe their visit, pick an AI-written draft in their own words and post it on Google themselves."
        breadcrumbs={[{ label: "Review" }, { label: "Review QR Codes" }]}
        actions={newButton}
      />
      <PlanLimitNotice usage={plan} resource="qrCodes" noun="QR codes" className="mb-3" />

      {list.loading && !list.data ? (
        <ListSkeleton />
      ) : list.error ? (
        <ErrorPanel message={list.error.message} onRetry={() => void list.refresh()} />
      ) : !list.data || list.data.length === 0 ? (
        <EmptyState
          icon={ScanQrCode}
          title="No review QR codes yet"
          description="Create one for your reception, billing counter or thank-you cards."
          action={
            activeBusinesses.length === 0 && !businesses.loading ? (
              <Link href="/dashboard/review/businesses" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">
                Add a business first
              </Link>
            ) : (
              newButton
            )
          }
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {list.data.map((q) => (
            <QrCard
              key={q.id}
              imageSrc={reviewHubApi.reviewQr.imageUrl(q.id, "png")}
              label={q.label}
              subtitle={q.business.name + (q.business.active ? "" : " (inactive)")}
              inactive={!q.business.active || q.status !== "active"}
              chips={
                <>
                  {q.placement && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {PLACEMENTS.find((p) => p.value === q.placement)?.label ?? q.placement}
                    </span>
                  )}
                </>
              }
              stats={
                <>
                  <span className="font-semibold text-slate-900">{q.scans}</span> scans ·{" "}
                  <span className="font-semibold text-slate-900">{q.opens}</span> Google opens
                </>
              }
              warning={
                !q.business.hasGoogleLink && (
                  <>
                    This business has no Google review link, so customers cannot finish.{" "}
                    <Link href="/dashboard/review/businesses" className="underline">
                      Fix it
                    </Link>
                  </>
                )
              }
              onCopy={() => void copyText(q.url)}
              openHref={q.url}
              pngHref={reviewHubApi.reviewQr.imageUrl(q.id, "png", true)}
              svgHref={reviewHubApi.reviewQr.imageUrl(q.id, "svg", true)}
              onPrint={() =>
                void printPoster({
                  businessName: q.business.name,
                  line: "Review us on Google",
                  svgUrl: reviewHubApi.reviewQr.imageUrl(q.id, "svg"),
                })
              }
              onShare={() => void shareLink(q.business.name, q.url)}
              onDelete={() => setToDelete(q)}
            />
          ))}
        </div>
      )}

      <CreateReviewQrDialog
        open={createOpen}
        businesses={activeBusinesses}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          void list.refresh();
          void plan.refresh();
        }}
      />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete this QR code?"
        description="Printed copies will show a 'not found' page after this."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}