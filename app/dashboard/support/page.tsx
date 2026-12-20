"use client";

/**
 * /dashboard/support — the tenant's support desk: open tickets, view threads,
 * and reply. Super admins answer from the platform side.
 */

import { useState } from "react";
import { LifeBuoy, Loader2, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Field, Input, Select, Textarea } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import { supportApi, type TicketDetail, type TicketPriority } from "@/lib/api/support";
import { ApiClientError } from "@/lib/fetcher";

const STATUS_STYLES: Record<string, string> = {
  OPEN: "bg-blue-100 text-blue-700",
  PENDING: "bg-amber-100 text-amber-700",
  RESOLVED: "bg-emerald-100 text-emerald-700",
  CLOSED: "bg-slate-200 text-slate-500",
};

export default function SupportPage() {
  const list = useApi(() => supportApi.list(), []);
  const [selected, setSelected] = useState<TicketDetail | null>(null);
  const [creating, setCreating] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ subject: "", message: "", priority: "NORMAL" as TicketPriority });
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!form.subject.trim() || !form.message.trim()) {
      toast.error("Subject and message are required");
      return;
    }
    setCreating(true);
    try {
      const t = await supportApi.create({ subject: form.subject.trim(), message: form.message.trim(), priority: form.priority });
      setSelected(t);
      setShowNew(false);
      setForm({ subject: "", message: "", priority: "NORMAL" });
      await list.refresh();
      toast.success("Ticket created");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not create ticket");
    } finally {
      setCreating(false);
    }
  }

  async function open(id: string) {
    try {
      setSelected(await supportApi.get(id));
    } catch {
      toast.error("Could not open ticket");
    }
  }

  async function sendReply() {
    if (!selected || !reply.trim()) return;
    setBusy(true);
    try {
      const t = await supportApi.reply(selected.id, reply.trim());
      setSelected(t);
      setReply("");
      await list.refresh();
    } catch {
      toast.error("Could not send reply");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Support"
        description="Get help from our team. Open a ticket and we'll get back to you."
        breadcrumbs={[{ label: "Support" }]}
        actions={
          <button onClick={() => { setShowNew(true); setSelected(null); }} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> New ticket
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Your tickets</h3>
          {list.loading ? (
            <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
          ) : (list.data?.items.length ?? 0) === 0 ? (
            <EmptyState icon={LifeBuoy} title="No tickets" description="Open a ticket to get help." />
          ) : (
            <ul className="space-y-1.5">
              {list.data!.items.map((t) => (
                <li key={t.id}>
                  <button onClick={() => open(t.id)} className={"w-full rounded-lg border px-2.5 py-2 text-left " + (selected?.id === t.id ? "border-blue-300 bg-blue-50/50" : "border-slate-100 hover:bg-slate-50")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12px] font-semibold text-slate-800">{t.subject}</span>
                      <span className={"shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold " + (STATUS_STYLES[t.status] ?? "")}>{t.status}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{new Date(t.lastMessageAt).toLocaleString()}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-2">
          {showNew ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">New support ticket</h3>
              <div className="space-y-3">
                <Field label="Subject" required><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
                <Field label="Priority">
                  <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TicketPriority })}>
                    {(["LOW", "NORMAL", "HIGH", "URGENT"] as TicketPriority[]).map((p) => <option key={p} value={p}>{p}</option>)}
                  </Select>
                </Field>
                <Field label="Message" required><Textarea rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
                <div className="flex gap-2">
                  <button onClick={create} disabled={creating} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
                    {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Submit
                  </button>
                  <button onClick={() => setShowNew(false)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
                </div>
              </div>
            </div>
          ) : !selected ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <EmptyState icon={LifeBuoy} title="No ticket open" description="Select a ticket or open a new one." />
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">{selected.subject}</h3>
                <span className={"rounded-full px-2 py-0.5 text-[11px] font-semibold " + (STATUS_STYLES[selected.status] ?? "")}>{selected.status}</span>
              </div>
              <div className="space-y-3">
                {selected.messages.map((m) => (
                  <div key={m.id} className={"rounded-lg p-3 text-[12px] " + (m.authorType === "SUPER_ADMIN" ? "bg-blue-50 border border-blue-100" : "bg-slate-50")}>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {m.authorType === "SUPER_ADMIN" ? "Support" : "You"} · {new Date(m.createdAt).toLocaleString()}
                    </div>
                    <p className="whitespace-pre-wrap text-slate-700">{m.body}</p>
                  </div>
                ))}
              </div>
              {selected.status !== "CLOSED" && (
                <div className="mt-3 flex gap-2">
                  <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type a reply…" onKeyDown={(e) => { if (e.key === "Enter") sendReply(); }} />
                  <button onClick={sendReply} disabled={busy} className="shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                    {busy ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : "Reply"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
