"use client";

/**
 * /dashboard/notifications — full notification center.
 *
 * The header bell shows the last few; this page is the searchable, paginated
 * archive with filters and bulk actions.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Field, Select } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import {
  notificationsApi,
  type NotificationDto,
  type NotificationLevelDto,
} from "@/lib/api/notifications";

const levelStyles: Record<NotificationLevelDto, string> = {
  INFO: "border-blue-200 bg-blue-50 text-blue-600",
  SUCCESS: "border-emerald-200 bg-emerald-50 text-emerald-600",
  WARNING: "border-amber-200 bg-amber-50 text-amber-600",
  CRITICAL: "border-rose-200 bg-rose-50 text-rose-600",
};

export default function NotificationsPage() {
  const router = useRouter();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const feed = useApi(
    () => notificationsApi.list({ page, pageSize: 25, unreadOnly }),
    [page, unreadOnly],
  );

  async function markAll() {
    setBusy(true);
    try {
      await notificationsApi.markAllRead();
      await feed.refresh();
      toast.success("All notifications marked read");
    } catch {
      toast.error("Could not mark all read");
    } finally {
      setBusy(false);
    }
  }

  async function clearRead() {
    setBusy(true);
    try {
      const { removed } = await notificationsApi.clearRead();
      await feed.refresh();
      toast.success(`Cleared ${removed} read notification${removed === 1 ? "" : "s"}`);
    } catch {
      toast.error("Could not clear notifications");
    } finally {
      setBusy(false);
    }
  }

  async function openItem(n: NotificationDto) {
    if (!n.read) {
      await notificationsApi.markRead([n.id]).catch(() => null);
      feed.setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((i) => (i.id === n.id ? { ...i, read: true } : i)),
              unread: Math.max(0, prev.unread - 1),
            }
          : prev,
      );
    }
    if (n.link) router.push(n.link);
  }

  async function dismiss(n: NotificationDto) {
    feed.setData((prev) =>
      prev ? { ...prev, items: prev.items.filter((i) => i.id !== n.id) } : prev,
    );
    await notificationsApi.dismiss(n.id).catch(() => feed.refresh());
  }

  const items = feed.data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Review alerts, leads, subscription updates, and AI recommendations across your workspace."
        breadcrumbs={[{ label: "Notifications" }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={markAll}
              disabled={busy || (feed.data?.unread ?? 0) === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" /> Mark all read
            </button>
            <button
              onClick={clearRead}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear read
            </button>
          </div>
        }
      />

      <div className="mb-4 max-w-xs">
        <Field label="Show">
          <Select
            value={unreadOnly ? "unread" : "all"}
            onChange={(e) => {
              setUnreadOnly(e.target.value === "unread");
              setPage(1);
            }}
          >
            <option value="all">All notifications</option>
            <option value="unread">Unread only</option>
          </Select>
        </Field>
      </div>

      {feed.loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <EmptyState
            icon={Bell}
            title={unreadOnly ? "No unread notifications" : "No notifications yet"}
            description="New reviews, leads, and alerts will show up here as they happen."
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {items.map((n) => (
            <div
              key={n.id}
              className={
                "group flex items-start gap-3 border-b border-slate-100 px-4 py-3 last:border-0 " +
                (n.read ? "" : "bg-blue-50/40")
              }
            >
              <span
                className={
                  "mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold " +
                  levelStyles[n.level]
                }
              >
                {n.level}
              </span>
              <button onClick={() => openItem(n)} className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-slate-900">
                    {n.title}
                  </span>
                  {!n.read && (
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                  )}
                </div>
                {n.body && (
                  <p className="mt-0.5 text-[12px] leading-snug text-slate-600">
                    {n.body}
                  </p>
                )}
                <div className="mt-1 text-[10px] text-slate-400">
                  {new Date(n.createdAt).toLocaleString()}
                </div>
              </button>
              <button
                onClick={() => dismiss(n)}
                className="rounded p-1 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-slate-600 group-hover:opacity-100"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {feed.data && feed.data.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {feed.data.page} of {feed.data.totalPages} · {feed.data.total} total
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={!feed.data.hasMore}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </>
  );
}
