"use client";

/**
 * /dashboard/reports — generate report snapshots and export to PDF or CSV.
 */

import { useState } from "react";
import {
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Field, Select } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import { reportsApi, type ReportDetail, type ReportKind, type ReportSection } from "@/lib/api/reports";
import { ApiClientError } from "@/lib/fetcher";

const KINDS: Array<{ value: ReportKind; label: string; desc: string }> = [
  { value: "BUSINESS", label: "Business report", desc: "Full snapshot: reviews, ratings, performance, activity." },
  { value: "REVIEW", label: "Review report", desc: "Ratings distribution, sentiment, and top locations." },
  { value: "PERFORMANCE", label: "Performance report", desc: "Google views, calls, clicks, and directions." },
  { value: "AI", label: "AI insights report", desc: "Health score plus AI summary and actions." },
  { value: "MONTHLY", label: "Monthly report", desc: "The last 30 days at a glance." },
  { value: "EXECUTIVE", label: "Executive summary", desc: "High-level KPIs and health for stakeholders." },
];

const PERIODS = [
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
  { value: 365, label: "Last 12 months" },
];

export default function ReportsPage() {
  const [kind, setKind] = useState<ReportKind>("BUSINESS");
  const [periodDays, setPeriodDays] = useState(30);
  const [generating, setGenerating] = useState(false);
  const [report, setReport] = useState<ReportDetail | null>(null);

  const history = useApi(() => reportsApi.list({ page: 1 }), []);

  async function generate() {
    setGenerating(true);
    try {
      const r = await reportsApi.generate({ kind, periodDays });
      setReport(r);
      await history.refresh();
      toast.success("Report generated");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function open(id: string) {
    try {
      setReport(await reportsApi.get(id));
    } catch {
      toast.error("Could not open report");
    }
  }

  async function remove(id: string) {
    await reportsApi.remove(id).catch(() => null);
    if (report?.id === id) setReport(null);
    await history.refresh();
  }

  return (
    <>
      <PageHeader
        title="Reports"
        description="Generate business, review, performance, and executive reports — export to PDF or CSV."
        breadcrumbs={[{ label: "Reports" }]}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Generator + history */}
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">New report</h3>
            <div className="space-y-3">
              <Field label="Report type">
                <Select value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
                  {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </Select>
              </Field>
              <p className="text-[11px] text-slate-500">{KINDS.find((k) => k.value === kind)?.desc}</p>
              <Field label="Period">
                <Select value={String(periodDays)} onChange={(e) => setPeriodDays(Number(e.target.value))}>
                  {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </Select>
              </Field>
              <button
                onClick={generate}
                disabled={generating}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Generate report
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">History</h3>
            {history.loading ? (
              <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : (history.data?.items.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500">No reports generated yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {history.data!.items.map((h) => (
                  <li key={h.id} className="group flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-2">
                    <button onClick={() => open(h.id)} className="min-w-0 text-left">
                      <div className="truncate text-[12px] font-semibold text-slate-800">{h.title}</div>
                      <div className="text-[10px] text-slate-400">{new Date(h.createdAt).toLocaleDateString()}</div>
                    </button>
                    <button onClick={() => remove(h.id)} className="text-slate-300 opacity-0 hover:text-rose-600 group-hover:opacity-100">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Preview */}
        <div className="lg:col-span-2">
          {!report ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <EmptyState icon={FileBarChart} title="No report open" description="Generate a report or pick one from history to preview and export it." />
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{report.payload.title}</h3>
                  <p className="text-[11px] text-slate-500">
                    {report.payload.businessName} · {report.payload.periodLabel} · {new Date(report.payload.generatedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a href={reportsApi.exportUrl(report.id, "pdf")} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                    <FileText className="h-3.5 w-3.5" /> PDF
                  </a>
                  <a href={reportsApi.exportUrl(report.id, "csv")} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                  </a>
                </div>
              </div>
              <div className="space-y-5 p-4">
                {report.payload.sections.map((s, i) => <SectionView key={i} section={s} />)}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function SectionView({ section }: { section: ReportSection }) {
  return (
    <section>
      <h4 className="mb-2 text-[13px] font-semibold text-blue-700">{section.title}</h4>
      {section.type === "kpis" && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {section.items.map((it, i) => (
            <div key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-[11px] text-slate-500">{it.label}</span>
              <span className="text-[12px] font-bold text-slate-900">{it.value}</span>
            </div>
          ))}
        </div>
      )}
      {section.type === "table" && (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                {section.columns.map((c, i) => <th key={i} className="py-1.5 pr-3 font-semibold">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {section.rows.map((row, ri) => (
                <tr key={ri} className="border-b border-slate-50">
                  {row.map((cell, ci) => <td key={ci} className="py-1.5 pr-3 text-slate-700">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.type === "list" && (
        <ul className="space-y-1">
          {section.items.map((it, i) => (
            <li key={i} className="flex gap-2 text-[12px] text-slate-700">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />{it}
            </li>
          ))}
        </ul>
      )}
      {section.type === "text" && <p className="text-[12px] leading-relaxed text-slate-700">{section.body}</p>}
    </section>
  );
}
