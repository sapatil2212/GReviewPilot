"use client";
/**
 * /dashboard/review/businesses: businesses that own review QR codes,
 * Google review links and social links.
 */
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, ExternalLink, Pencil, Plus, Store, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { useApi } from "@/lib/api/useApi";
import { reviewHubApi, type RvBusinessDto } from "@/lib/api/reviewHub";
import { BusinessMark, SocialLogo } from "@/components/review-hub/social-logo";
import { ErrorPanel, GhostButton, ListSkeleton, PrimaryButton } from "@/components/review-hub/ui";
import { BusinessFormDialog } from "./_components/business-form";

export default function ReviewBusinessesPage() {
  const list = useApi(() => reviewHubApi.businesses.list(), []);
  const [editing, setEditing] = useState<RvBusinessDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<RvBusinessDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function copyLink(b: RvBusinessDto) {
    try {
      // Use the URL already in the list so the clipboard write stays inside the
      // tap: Safari drops clipboard access after an awaited network request.
      const url = b.reviewUrl ?? (await reviewHubApi.businesses.link(b.id)).url;
      await navigator.clipboard.writeText(url);
      toast.success("Review link copied");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not copy the link");
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await reviewHubApi.businesses.remove(toDelete.id);
      toast.success("Business deleted");
      await list.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Businesses"
        description="Add the businesses you collect Google reviews for. Each one gets its own review link and social links."
        breadcrumbs={[{ label: "Review" }, { label: "Businesses" }]}
        actions={
          <PrimaryButton
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Add business
          </PrimaryButton>
        }
      />

      {list.loading && !list.data ? (
        <ListSkeleton />
      ) : list.error ? (
        <ErrorPanel message={list.error.message} onRetry={() => void list.refresh()} />
      ) : !list.data || list.data.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No businesses yet"
          description="Add your business with its Google review link and social profiles, then create QR codes for it."
          action={
            <PrimaryButton
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add business
            </PrimaryButton>
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.data.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-start gap-3">
                <BusinessMark name={b.name} logoUrl={b.logoUrl} size={48} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-slate-900">{b.name}</h3>
                  <p className="truncate text-xs text-slate-500">{b.category || "No category"}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span
                      className={
                        "rounded-full px-2 py-0.5 text-[11px] font-medium " +
                        (b.googleReviewUrl ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")
                      }
                    >
                      {b.googleReviewUrl ? "Google link set" : "No Google link"}
                    </span>
                    {b.status !== "active" && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Inactive</span>
                    )}
                  </div>
                  {b.socialLinks.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {b.socialLinks.map((l) => (
                        <SocialLogo key={l.platform} platform={l.platform} size="sm" />
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <GhostButton
                  onClick={() => {
                    setEditing(b);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </GhostButton>
                <GhostButton onClick={() => void copyLink(b)} disabled={!b.googleReviewUrl} title={b.googleReviewUrl ? undefined : "Add a Google review link first"}>
                  <Copy className="h-3.5 w-3.5" /> Copy review link
                </GhostButton>
                <Link
                  href="/dashboard/review/all-in-one"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> QR codes
                </Link>
                <GhostButton onClick={() => setToDelete(b)} className="ml-auto text-red-600">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </GhostButton>
              </div>
            </div>
          ))}
        </div>
      )}

      <BusinessFormDialog
        open={formOpen}
        business={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => void list.refresh()}
      />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete this business?"
        description="Its QR codes stop working: anyone scanning a printed code will see a 'not found' page."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}