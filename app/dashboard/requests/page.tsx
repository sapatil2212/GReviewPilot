"use client";

/**
 * /dashboard/requests — the workspace lead inbox.
 *
 * Every website form submission across every site, as a workable pipeline:
 * filter, assign, set follow-up reminders, add notes, change status, export.
 */

import { useState } from "react";
import {
  CalendarClock,
  Download,
  Inbox,
  Loader2,
  Mail,
  Phone,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Field, Input, Select } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import { leadsApi, type LeadStatus } from "@/lib/api/leads";
import { teamApi } from "@/lib/api";
import { ApiClientError } from "@/lib/fetcher";

const STATUSES: LeadStatus[] = ["NEW", "READ", "REPLIED", "ARCHIVED", "SPAM"];
const STATUS_STYLES: Record<LeadStatus, string> = {
  NEW: "bg-blue-100 text-blue-700",
  READ: "bg-slate-100 text-slate-600",
  REPLIED: "bg-emerald-100 text-emerald-700",
  ARCHIVED: "bg-slate-200 text-slate-500",
  SPAM: "bg-rose-100 text-rose-700",
};

export default function LeadsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<LeadStatus | "">("");
  const [assignee, setAssignee] = useState("");
  const [followUpDue, setFollowUpDue] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteBody, setNoteBody] = useState("");

  const stats = useApi(() => leadsApi.stats(), []);
  const members = useApi(() => teamApi.listMembers({ pageSize: 100 }), []);
  const list = useApi(
    () =>
      leadsApi.list({
        search: search || undefined,
        status: status || undefined,
        assignedToId: assignee || undefined,
        followUpDue: followUpDue || undefined,
        pageSize: 50,
      }),
    [search, status, assignee, followUpDue],
  );
  const detail = useApi(() => (selectedId ? leadsApi.get(selectedId) : Promise.resolve(null)), [selectedId]);

  const memberName = (id: string | null) => {
    if (!id) return null;
    const m = members.data?.items.find((x) => x.id === id);
    return m ? `${m.firstName} ${m.lastName}` : "Assigned";
  };

  async function patch(id: string, body: Parameters<typeof leadsApi.update>[1], msg = "Updated") {
    try {
      await leadsApi.update(id, body);
      await Promise.all([list.refresh(), detail.refresh(), stats.refresh()]);
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Update failed");
    }
  }

  async function addNote() {
    if (!selectedId || !noteBody.trim()) return;
    try {
      await leadsApi.addNote(selectedId, noteBody.trim());
      setNoteBody("");
      await detail.refresh();
      await list.refresh();
      toast.success("Note added");
    } catch {
      toast.error("Could not add note");
    }
  }

  function exportCsv() {
    const url = leadsApi.exportUrl({
      status: status || undefined,
      assignedToId: assignee || undefined,
      followUpDue: followUpDue || undefined,
    });
    window.open(url, "_blank");
  }

  const d = detail.data;

  return (
    <>
      <PageHeader
        title="Leads"
        description="Every enquiry from your websites, in one pipeline — assign owners, set reminders, and never let a lead go cold."
        breadcrumbs={[{ label: "Leads" }]}
        actions={
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Inbox} label="Total leads" value={stats.data?.total ?? "—"} accent="blue" />
        <KpiCard icon={Mail} label="Unread" value={stats.data?.unread ?? "—"} accent="violet" />
        <KpiCard icon={Users} label="Unassigned" value={stats.data?.unassigned ?? "—"} accent="amber" />
        <KpiCard icon={CalendarClock} label="Follow-ups due" value={stats.data?.followUpsDue ?? "—"} accent={(stats.data?.followUpsDue ?? 0) > 0 ? "rose" : "emerald"} />
      </div>

      {/* Filters */}
      <div className="mb-4 grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input placeholder="Search name, email, phone…" value={search} onChange={(e) => setSearch(e.target.value)} compact />
        <Select value={status} onChange={(e) => setStatus(e.target.value as LeadStatus | "")} compact>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} compact>
          <option value="">All assignees</option>
          {members.data?.items.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
          <input type="checkbox" checked={followUpDue} onChange={(e) => setFollowUpDue(e.target.checked)} className="rounded border-slate-300" />
          Follow-ups due only
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* List */}
        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {list.loading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : (list.data?.items.length ?? 0) === 0 ? (
              <div className="p-4"><EmptyState icon={Inbox} title="No leads yet" description="Website form submissions land here as they arrive." /></div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {list.data!.items.map((l) => (
                  <li key={l.id}>
                    <button
                      onClick={() => setSelectedId(l.id)}
                      className={"flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 " + (selectedId === l.id ? "bg-blue-50/50" : l.status === "NEW" ? "bg-blue-50/20" : "")}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13px] font-semibold text-slate-800">{l.name ?? "Unnamed lead"}</span>
                          <span className={"rounded-full px-1.5 py-0.5 text-[9px] font-semibold " + STATUS_STYLES[l.status]}>{l.status}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 truncate text-[11px] text-slate-500">
                          {l.email && <span className="truncate">{l.email}</span>}
                          {l.formName && <span>· {l.formName}</span>}
                          {l.source && <span>· {l.source}</span>}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {l.assignedToId && <div className="text-[10px] font-medium text-blue-600">{memberName(l.assignedToId)}</div>}
                        <div className="text-[10px] text-slate-400">{new Date(l.createdAt).toLocaleDateString()}</div>
                        {l.followUpAt && <div className="text-[10px] font-semibold text-amber-600">⏰ {new Date(l.followUpAt).toLocaleDateString()}</div>}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Detail */}
        <div>
          {!selectedId ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
              Select a lead to view details, assign an owner, and add notes.
            </div>
          ) : detail.loading || !d ? (
            <div className="flex justify-center rounded-2xl border border-slate-200 bg-white py-10"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <div className="text-sm font-bold text-slate-900">{d.name ?? "Unnamed lead"}</div>
                <div className="mt-1 space-y-0.5 text-[11px] text-slate-500">
                  {d.email && <div className="flex items-center gap-1"><Mail className="h-3 w-3" /> {d.email}</div>}
                  {d.phone && <div className="flex items-center gap-1"><Phone className="h-3 w-3" /> {d.phone}</div>}
                  <div>{d.formName ?? "Form"}{d.siteName ? ` · ${d.siteName}` : ""}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Field label="Status" compact>
                  <Select value={d.status} compact onChange={(e) => patch(d.id, { status: e.target.value as LeadStatus }, "Status updated")}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
                <Field label="Assignee" compact>
                  <Select value={d.assignedToId ?? ""} compact onChange={(e) => patch(d.id, { assignedToId: e.target.value || null }, "Assignment updated")}>
                    <option value="">Unassigned</option>
                    {members.data?.items.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}
                  </Select>
                </Field>
              </div>

              <Field label="Follow-up reminder" compact>
                <Input
                  type="date"
                  compact
                  value={d.followUpAt ? d.followUpAt.slice(0, 10) : ""}
                  onChange={(e) => patch(d.id, { followUpAt: e.target.value ? new Date(e.target.value).toISOString() : null }, "Reminder set")}
                />
              </Field>

              {/* Submitted fields */}
              {d.fields.length > 0 && (
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Submission</div>
                  <dl className="space-y-1">
                    {d.fields.map((f) => (
                      <div key={f.key} className="flex justify-between gap-2 text-[11px]">
                        <dt className="text-slate-500">{f.key}</dt>
                        <dd className="max-w-[60%] truncate text-right font-medium text-slate-700">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {/* Notes */}
              <div>
                <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                  <UserCheck className="h-3.5 w-3.5" /> Notes ({d.notes.length})
                </div>
                <div className="flex gap-1.5">
                  <Input compact placeholder="Add a note…" value={noteBody} onChange={(e) => setNoteBody(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addNote(); }} />
                  <button onClick={addNote} className="shrink-0 rounded-md bg-slate-900 px-2.5 text-xs font-semibold text-white hover:bg-slate-800">Add</button>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {d.notes.map((n) => (
                    <li key={n.id} className="group rounded-md border border-slate-100 bg-white p-2 text-[11px]">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-slate-700">{n.body}</p>
                        <button onClick={async () => { await leadsApi.removeNote(d.id, n.id).catch(() => null); detail.refresh(); }} className="shrink-0 text-slate-300 opacity-0 hover:text-rose-600 group-hover:opacity-100">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="mt-0.5 text-[9px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
