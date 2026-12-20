"use client";

/**
 * /super-admin/support — triage tickets across all workspaces.
 */

import { useState } from "react";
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
  const stats = useApi(() => apiFetch<{ open: number; pending: number; resolved: number }>("/api/super-admin/support/stats").then((r) => r.data), []);
  const list = useApi(
    () => apiFetch<{ items: TicketSummary[] }>(`/api/super-admin/support${statusFilter ? `?status=${statusFilter}` : ""}`).then((r) => r.data),
    [statusFilter],
  );
  const [selected, setSelected] = useState<TicketDetail | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(id: string) {
    setSelected(await apiFetch<TicketDetail>(`/api/super-admin/support/${id}`).then((r) => r.data).catch(() => null));
  }
  async function sendReply() {
    if (!selected || !reply.trim()) return;
    setBusy(true);
    try {
      const t = await apiFetch<TicketDetail>(`/api/super-admin/support/${selected.id}/reply`, { method: "POST", body: JSON.stringify({ body: reply.trim() }) }).then((r) => r.data);
      setSelected(t);
      setReply("");
      await Promise.all([list.refresh(), stats.refresh()]);
    } catch {
      toast.error("Reply failed");
    } finally {
      setBusy(false);
    }
  }
  async function setStatus(status: string) {
    if (!selected) return;
    try {
      const t = await apiFetch<TicketDetail>(`/api/super-admin/support/${selected.id}/status`, { method: "POST", body: JSON.stringify({ status }) }).then((r) => r.data);
      setSelected(t);
      await Promise.all([list.refresh(), stats.refresh()]);
      toast.success(`Marked ${status}`);
    } catch {
      toast.error("Could not update status");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Support</h1>
        <p className="text-sm text-slate-400">Tickets across every workspace.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Open" value={stats.data?.open ?? "—"} />
        <Kpi label="Pending" value={stats.data?.pending ?? "—"} />
        <Kpi label="Resolved" value={stats.data?.resolved ?? "—"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Queue</h2>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200">
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <ul className="space-y-1.5">
            {list.data?.items.map((t) => (
              <li key={t.id}>
                <button onClick={() => open(t.id)} className={"w-full rounded-lg border px-2.5 py-2 text-left " + (selected?.id === t.id ? "border-blue-500/50 bg-blue-500/10" : "border-slate-800 hover:bg-slate-800/50")}>
                  <div className="truncate text-[12px] font-semibold text-white">{t.subject}</div>
                  <div className="text-[10px] text-slate-500">{t.tenantName} · {t.status} · {t.priority}</div>
                </button>
              </li>
            ))}
            {(list.data?.items.length ?? 0) === 0 && <li className="text-xs text-slate-500">No tickets.</li>}
          </ul>
        </div>

        <div className="lg:col-span-2">
          {!selected ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-500">Select a ticket.</div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-white">{selected.subject}</h2>
                <select value={selected.status} onChange={(e) => setStatus(e.target.value)} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200">
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                {selected.messages.map((m) => (
                  <div key={m.id} className={"rounded-lg p-3 text-[12px] " + (m.authorType === "SUPER_ADMIN" ? "bg-blue-500/10 border border-blue-500/20" : "bg-slate-800/50")}>
                    <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">{m.authorType === "SUPER_ADMIN" ? "You (support)" : "Customer"} · {new Date(m.createdAt).toLocaleString()}</div>
                    <p className="whitespace-pre-wrap text-slate-200">{m.body}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply…" className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200" onKeyDown={(e) => { if (e.key === "Enter") sendReply(); }} />
                <button onClick={sendReply} disabled={busy} className="rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">Reply</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="text-2xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-400">{label}</div>
    </div>
  );
}
