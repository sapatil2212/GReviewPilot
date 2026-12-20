"use client";

/**
 * /dashboard/competitors — track local competitors and run an AI comparison
 * of your rating and review volume against them.
 */

import { useState } from "react";
import {
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Field, Input, Textarea } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import { competitorsApi } from "@/lib/api/growth";
import { ApiClientError } from "@/lib/fetcher";

export default function CompetitorsPage() {
  const list = useApi(() => competitorsApi.list(), []);
  const analysis = useApi(() => competitorsApi.getAnalysis(90), []);
  const [adding, setAdding] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [form, setForm] = useState({ name: "", placeId: "", city: "", rating: "", reviewCount: "", note: "" });

  async function add() {
    if (!form.name.trim()) {
      toast.error("Enter a competitor name");
      return;
    }
    setAdding(true);
    try {
      await competitorsApi.create({
        name: form.name.trim(),
        placeId: form.placeId.trim() || undefined,
        city: form.city.trim() || undefined,
        rating: form.rating ? Number(form.rating) : undefined,
        reviewCount: form.reviewCount ? Number(form.reviewCount) : undefined,
        note: form.note.trim() || undefined,
      });
      setForm({ name: "", placeId: "", city: "", rating: "", reviewCount: "", note: "" });
      await list.refresh();
      toast.success("Competitor added");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not add competitor");
    } finally {
      setAdding(false);
    }
  }

  async function remove(id: string) {
    await competitorsApi.remove(id).catch(() => null);
    await list.refresh();
  }

  async function refresh(id: string) {
    try {
      await competitorsApi.refresh(id);
      await list.refresh();
      toast.success("Refreshed from Google");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Refresh failed");
    }
  }

  async function generate() {
    setGenerating(true);
    try {
      await competitorsApi.generateAnalysis(90);
      await analysis.refresh();
      toast.success("Analysis updated");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  const items = list.data?.items ?? [];
  const report = analysis.data?.report?.payload ?? null;

  return (
    <>
      <PageHeader
        title="Competitors"
        description="Benchmark your rating and review volume against your local rivals, with AI-driven positioning."
        breadcrumbs={[{ label: "AI Growth", href: "/dashboard/growth" }, { label: "Competitors" }]}
        actions={
          <button
            onClick={generate}
            disabled={generating || items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Run analysis
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Add + list */}
        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Add a competitor</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Business name" required>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Rival Cafe" />
              </Field>
              <Field label="Google Place ID" hint="optional">
                <Input value={form.placeId} onChange={(e) => setForm({ ...form, placeId: e.target.value })} placeholder="ChIJ… (auto-fetches rating)" />
              </Field>
              <Field label="City" hint="optional">
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Rating" hint="0-5">
                  <Input type="number" min={0} max={5} step={0.1} value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} />
                </Field>
                <Field label="Reviews" hint="count">
                  <Input type="number" min={0} value={form.reviewCount} onChange={(e) => setForm({ ...form, reviewCount: e.target.value })} />
                </Field>
              </div>
              <Field label="Note" hint="optional" className="sm:col-span-2">
                <Textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </Field>
            </div>
            <button
              onClick={add}
              disabled={adding}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Add competitor
            </button>
            <p className="mt-2 text-[10px] text-slate-400">
              Add a Google Place ID to auto-fetch live rating and review count (requires Places API). Otherwise enter them manually.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Tracked competitors ({items.length})</h3>
            {list.loading ? (
              <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : items.length === 0 ? (
              <EmptyState icon={TrendingUp} title="No competitors yet" description="Add rivals above to benchmark against them." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((c) => (
                  <li key={c.id} className="flex items-center justify-between py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-slate-800">{c.name}</div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        {c.rating != null && (
                          <span className="inline-flex items-center gap-0.5">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {c.rating.toFixed(1)}
                          </span>
                        )}
                        {c.reviewCount != null && <span>{c.reviewCount.toLocaleString()} reviews</span>}
                        {c.city && <span>· {c.city}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {c.placeId && (
                        <button onClick={() => refresh(c.id)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Refresh from Google">
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button onClick={() => remove(c.id)} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Remove">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Analysis */}
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Trophy className="h-4 w-4 text-amber-500" /> Your standing
            </h3>
            {!report ? (
              <p className="text-xs text-slate-500">Run the analysis to see how you rank by rating and review volume.</p>
            ) : (
              <>
                <div className="mb-3 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-lg font-bold text-slate-900">#{report.ranking.yourRatingRank ?? "—"}</div>
                    <div className="text-[10px] text-slate-500">by rating</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-lg font-bold text-slate-900">#{report.ranking.yourVolumeRank ?? "—"}</div>
                    <div className="text-[10px] text-slate-500">by review volume</div>
                  </div>
                </div>
                <p className="text-[12px] leading-snug text-slate-700">{report.summary}</p>
                <div className="mt-3 space-y-1.5">
                  {report.ranking.byRating.map((r, i) => (
                    <div key={i} className={"flex items-center justify-between rounded-md px-2 py-1 text-[11px] " + (r.isYou ? "bg-blue-50 font-semibold text-blue-800" : "text-slate-600")}>
                      <span className="truncate">{i + 1}. {r.name}{r.isYou ? " (you)" : ""}</span>
                      <span>{r.rating?.toFixed(1) ?? "—"}★</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {report && report.opportunities.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Opportunities</h3>
              <ul className="space-y-1.5">
                {report.opportunities.map((o, i) => (
                  <li key={i} className="flex gap-2 text-[12px] text-slate-700">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />{o}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report && report.threats.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Threats</h3>
              <ul className="space-y-1.5">
                {report.threats.map((t, i) => (
                  <li key={i} className="flex gap-2 text-[12px] text-slate-700">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />{t}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
