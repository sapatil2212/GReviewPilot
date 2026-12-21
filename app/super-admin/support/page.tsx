"use client";

/**
 * /super-admin/support — real-time support ticket triage across all workspaces.
 */

import { useState } from "react";
import { LifeBuoy, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/fetcher";
import { useApi } from "@/lib/api/useApi";

interface TicketSummary {
  id: string;
  tenantName: string | null;
  subject: string;
  status: string;
  priority: string;
  lastMessageAt: string;
}

interface TicketDetail extends TicketSummary {
  messages: Array<{ id: string; authorType: string; body: string; createdAt: string }>;
}

const STATUSES = ["OPEN", "PENDING", "RESOLVED", "CLOSED"];

export default function SuperAdminSupportPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const stats = useApi(
    () => apiFetch<{ open: number; pending: number; resolved: number }>("/api/super-admin/support/stats").then((r) => r.data),
    [],
  );
  const list = useApi(
    () =>
      apiFetch<{ items: TicketSummary[] }>(
        `/api/super-admin/support${statusFilter ? `?status=${statusFilter}` : ""}`,
      ).then((r) => r.data),
    [statusFilter],
  );
  const [selected, setSelected] = useState<TicketDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function refreshAll() {
    await Promise.all([list.refresh(), stats.refresh()]);
    if (selected) {
      await open(selected.id);
    }
  }

  async function open(id: string) {
    setLoadingDetail(true);
    try {
      const detail = await apiFetch<TicketDetail>(`/api/super-admin/support/${id}`).then((r) => r.data);
      setSelected(detail);
    } catch {
      toast.error("Could not load ticket details");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function sendReply() {
    if (!selected || !reply.trim()) return;
    setBusy(true);
    try {
      const t = await apiFetch<TicketDetail>(`/api/super-admin/support/${selected.id}/reply`, {
        method: "POST",
        body: JSON.stringify({ body: reply.trim() }),
      }).then((r) => r.data);
      setSelected(t);
      setReply("");
      await Promise.all([list.refresh(), stats.refresh()]);
      toast.success("Reply sent");
    } catch {
      toast.error("Reply failed");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: string) {
    if (!selected) return;
    try {
      const t = await apiFetch<TicketDetail>(`/api/super-admin/support/${selected.id}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      }).then((r) => r.data);
      setSelected(t);
      await Promise.all([list.refresh(), stats.refresh()]);
      toast.success(`Marked ${status}`);
    } catch {
      toast.error("Could not update status");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-blue-400" />
            <span>Support Desk</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Live support tickets submitted by workspace users across GReviewPilot.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${list.loading || stats.loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Open Tickets" value={stats.data?.open ?? "—"} accent="text-amber-400" />
        <Kpi label="Pending Response" value={stats.data?.pending ?? "—"} accent="text-blue-400" />
        <Kpi label="Resolved" value={stats.data?.resolved ?? "—"} accent="text-emerald-400" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Ticket Queue</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
            >
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <ul className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
            {list.data?.items.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => void open(t.id)}
                  className={
                    "w-full rounded-xl border px-3 py-2.5 text-left transition " +
                    (selected?.id === t.id
                      ? "border-blue-500/50 bg-blue-500/10"
                      : "border-slate-800 bg-slate-950/40 hover:bg-slate-800/50")
                  }
                >
                  <div className="truncate text-xs font-semibold text-white">{t.subject}</div>
                  <div className="mt-1 flex items-center justify-between text-[10.5px] text-slate-400">
                    <span className="truncate">{t.tenantName ?? "Workspace"}</span>
                    <span className="ml-2 shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-300">
                      {t.status} · {t.priority}
                    </span>
                  </div>
                </button>
              </li>
            ))}
            {(list.data?.items.length ?? 0) === 0 && (
              <li className="py-8 text-center text-xs text-slate-500">No tickets found.</li>
            )}
          </ul>
        </div>

        <div className="lg:col-span-2">
          {loadingDetail ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="h-4 w-4 animate-spin text-blue-400" />
              <span>Loading conversation…</span>
            </div>
          ) : !selected ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center text-xs text-slate-500">
              Select a ticket from the queue to view messages and reply.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-white">{selected.subject}</h2>
                  <p className="text-[11px] text-slate-400">
                    {selected.tenantName ?? "Workspace"} · Priority: {selected.priority}
                  </p>
                </div>
                <select
                  value={selected.status}
                  onChange={(e) => void setStatus(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      "rounded-xl p-3 text-xs " +
                      (m.authorType === "SUPER_ADMIN"
                        ? "bg-blue-500/10 border border-blue-500/25 ml-6"
                        : "bg-slate-800/60 border border-slate-700/50 mr-6")
                    }
                  >
                    <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                      {m.authorType === "SUPER_ADMIN" ? "You (Super Admin)" : "Customer"} ·{" "}
                      {new Date(m.createdAt).toLocaleString()}
                    </div>
                    <p className="whitespace-pre-wrap text-slate-200 leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write a reply to customer…"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendReply();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => void sendReply()}
                  disabled={busy || !reply.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Reply</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, accent = "text-white" }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
      <div className={`text-2xl font-bold ${accent}`}>{value}</div>
      <div className="text-xs text-slate-400 mt-0.5">{label}</div>
    </div>
  );
}
