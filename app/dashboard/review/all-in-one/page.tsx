"use client";
/**
 * /dashboard/review/all-in-one: one printable QR that opens a page with
 * Google review + Follow us (and Book, once a public booking page exists).
 */
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, Share2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { useApi } from "@/lib/api/useApi";
import { reviewHubApi, type RvAllInOneDto } from "@/lib/api/reviewHub";
import { QrCard } from "@/components/review-hub/qr-card";
import { copyText, printPoster, shareLink } from "@/components/review-hub/qr-actions";
import { ErrorPanel, ListSkeleton, PrimaryButton } from "@/components/review-hub/ui";
import { CreateAllInOneDialog } from "./_components/create-all-in-one";
import { PlanLimitNotice, usePlanUsage } from "@/components/dashboard/plan-limit";

const SECTION_LABEL = { booking: "Booking", review: "Google review", social: "Social links" } as const;

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : "Never";
}

export default function AllInOnePage() {
  const list = useApi(() => reviewHubApi.allInOne.list(), []);
  const businesses = useApi(() => reviewHubApi.businesses.list(), []);
  const options = useApi(() => reviewHubApi.allInOne.options(), []);
  const [createOpen, setCreateOpen] = useState(false);
  const plan = usePlanUsage();
  const qrLimitReached = plan.atLimit("qrCodes");
  const [toDelete, setToDelete] = useState<RvAllInOneDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeBusinesses = (businesses.data ?? []).filter((b) => b.status === "active");

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await reviewHubApi.allInOne.remove(toDelete.id);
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
        title="All-in-One QR"
        description="One QR for Google reviews and your social profiles."
        breadcrumbs={[{ label: "Review" }, { label: "All-in-One QR" }]}
        actions={newButton}
      />
      <PlanLimitNotice usage={plan} resource="qrCodes" noun="QR codes" className="mb-3" />

      {list.loading && !list.data ? (
        <ListSkeleton />
      ) : list.error ? (
        <ErrorPanel message={list.error.message} onRetry={() => void list.refresh()} />
      ) : !list.data || list.data.length === 0 ? (
        <EmptyState
          icon={Share2}
          title="No all-in-one QR codes yet"
          description="Print one QR at the counter so customers can review you on Google and follow you, without separate codes."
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
          {list.data.map((q) => {
            const sections = [q.showBooking && "Book", q.showReview && "Review", q.showSocial && "Follow"].filter(Boolean).join(" · ");
            return (
              <QrCard
                key={q.id}
                imageSrc={reviewHubApi.allInOne.imageUrl(q.id, "png")}
                label={q.label}
                subtitle={q.business.name + (q.business.active ? "" : " (inactive)")}
                inactive={!q.business.active}
                chips={
                  <>
                    {q.showBooking && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Book</span>}
                    {q.showReview && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">Review</span>}
                    {q.showSocial && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">Follow ({q.socialCount})</span>}
                  </>
                }
                stats={
                  <>
                    <span className="font-semibold text-slate-900">{q.scans}</span> scans · last {when(q.lastScanAt)}
                  </>
                }
                warning={
                  q.missing.length > 0 && (
                    <>
                      Not showing: {q.missing.map((m) => SECTION_LABEL[m]).join(", ")}.{" "}
                      <Link href="/dashboard/review/businesses" className="underline">
                        Fix it before printing
                      </Link>
                    </>
                  )
                }
                onCopy={() => void copyText(q.url)}
                openHref={q.url}
                pngHref={reviewHubApi.allInOne.imageUrl(q.id, "png", true)}
                svgHref={reviewHubApi.allInOne.imageUrl(q.id, "svg", true)}
                onPrint={() =>
                  void printPoster({
                    businessName: q.business.name,
                    line: sections,
                    svgUrl: reviewHubApi.allInOne.imageUrl(q.id, "svg"),
                  })
                }
                onShare={() => void shareLink(q.business.name, q.url)}
                onDelete={() => setToDelete(q)}
              />
            );
          })}
        </div>
      )}

      <CreateAllInOneDialog
        open={createOpen}
        businesses={activeBusinesses}
        bookingAvailable={Boolean(options.data?.booking)}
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