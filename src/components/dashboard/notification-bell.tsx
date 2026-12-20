"use client";

/**
 * Header notification bell.
 *
 * Polls the unread count on an interval (cheap endpoint) and lazily loads
 * the recent feed only when the dropdown is opened. Rendered by AppHeader so
 * it is present on every dashboard route.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, Loader2, X } from "lucide-react";
import {
  notificationsApi,
  type NotificationDto,
  type NotificationLevelDto,
} from "@/lib/api/notifications";

const POLL_MS = 60_000;

const levelDot: Record<NotificationLevelDto, string> = {
  INFO: "bg-blue-500",
  SUCCESS: "bg-emerald-500",
  WARNING: "bg-amber-500",
  CRITICAL: "bg-rose-500",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const loadCount = useCallback(async () => {
    try {
      const { unread } = await notificationsApi.unreadCount();
      setUnread(unread);
    } catch {
      /* silent — the bell must never surface an error toast */
    }
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const feed = await notificationsApi.list({ pageSize: 8 });
      setItems(feed.items);
      setUnread(feed.unread);
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCount();
    const t = setInterval(loadCount, POLL_MS);
    return () => clearInterval(t);
  }, [loadCount]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void loadFeed();
  }

  async function markAll() {
    try {
      await notificationsApi.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch {
      /* silent */
    }
  }

  async function dismiss(id: string, wasUnread: boolean) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    if (wasUnread) setUnread((u) => Math.max(0, u - 1));
    try {
      await notificationsApi.dismiss(id);
    } catch {
      void loadFeed();
    }
  }

  function openItem(n: NotificationDto) {
    if (!n.read) {
      void notificationsApi.markRead([n.id]);
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={toggle}
        className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[22rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <div className="text-xs font-bold text-slate-900">Notifications</div>
            {unread > 0 && (
              <button
                onClick={markAll}
                className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
              >
                <Check className="h-3 w-3" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[22rem] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">
                You&apos;re all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={
                    "group flex gap-2.5 border-b border-slate-50 px-4 py-2.5 transition hover:bg-slate-50 " +
                    (n.read ? "" : "bg-blue-50/40")
                  }
                >
                  <span
                    className={
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full " + levelDot[n.level]
                    }
                  />
                  <button
                    onClick={() => openItem(n)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[12.5px] font-semibold text-slate-800">
                      {n.title}
                    </div>
                    {n.body && (
                      <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-slate-500">
                        {n.body}
                      </div>
                    )}
                    <div className="mt-1 text-[10px] text-slate-400">
                      {timeAgo(n.createdAt)}
                    </div>
                  </button>
                  <button
                    onClick={() => dismiss(n.id, !n.read)}
                    className="h-5 w-5 shrink-0 rounded text-slate-300 opacity-0 transition hover:bg-slate-200 hover:text-slate-600 group-hover:opacity-100"
                    aria-label="Dismiss"
                  >
                    <X className="mx-auto h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <Link
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 px-4 py-2.5 text-center text-[11px] font-semibold text-blue-600 hover:bg-slate-50"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
