"use client";

/**
 * /dashboard/growth — the AI growth hub.
 *
 * Tabs over the advanced-AI reports (health score, action center, coach,
 * reputation, website audit, photo coverage, marketing calendar). Each tab is
 * a self-contained InsightSection that lazily loads its cached report and can
 * regenerate on demand.
 */

import { useState, type ReactNode } from "react";
import {
  Activity,
  CalendarDays,
  Camera,
  Gauge,
  Globe,
  Lightbulb,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { useApi } from "@/lib/api/useApi";
import {
  advancedInsightsApi,
  type ActionCenterPayload,
  type CalendarPayload,
  type CoachPayload,
  type HealthPayload,
  type InsightKindSlug,
  type PhotoPayload,
  type ReputationPayload,
  type WebsiteAuditPayload,
} from "@/lib/api/growth";

const TABS: Array<{ id: InsightKindSlug; label: string; icon: typeof Gauge }> = [
  { id: "health-score", label: "Health Score", icon: Gauge },
  { id: "action-center", label: "Action Center", icon: Target },
  { id: "business-coach", label: "Business Coach", icon: Lightbulb },
  { id: "reputation", label: "Reputation", icon: ShieldAlert },
  { id: "website-audit", label: "Website Audit", icon: Globe },
  { id: "photo-analysis", label: "Photos", icon: Camera },
  { id: "marketing-calendar", label: "Calendar", icon: CalendarDays },
];

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-rose-100 text-rose-700",
  medium: "bg-amber-100 text-amber-700",
  low: "bg-slate-200 text-slate-600",
};

export default function GrowthPage() {
  const [tab, setTab] = useState<InsightKindSlug>("health-score");
  const [periodDays, setPeriodDays] = useState(90);

  return (
    <>
      <PageHeader
        title="AI Growth"
        description="Your business health, priorities, competitive standing, and a coach that tells you what to do next."
        breadcrumbs={[{ label: "AI Growth" }]}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-200">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={
                "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition " +
                (active
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800")
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "health-score" && (
        <InsightSection<HealthPayload> kind="health-score" periodDays={periodDays} render={renderHealth} />
      )}
      {tab === "action-center" && (
        <InsightSection<ActionCenterPayload> kind="action-center" periodDays={periodDays} render={renderActions} />
      )}
      {tab === "business-coach" && (
        <InsightSection<CoachPayload> kind="business-coach" periodDays={periodDays} render={renderCoach} />
      )}
      {tab === "reputation" && (
        <InsightSection<ReputationPayload> kind="reputation" periodDays={periodDays} render={renderReputation} />
      )}
      {tab === "website-audit" && (
        <InsightSection<WebsiteAuditPayload> kind="website-audit" periodDays={periodDays} render={renderWebsite} />
      )}
      {tab === "photo-analysis" && (
        <InsightSection<PhotoPayload> kind="photo-analysis" periodDays={periodDays} render={renderPhotos} />
      )}
      {tab === "marketing-calendar" && (
        <InsightSection<CalendarPayload> kind="marketing-calendar" periodDays={periodDays} render={renderCalendar} />
      )}

      <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
        <span>Window:</span>
        {[30, 90, 365].map((d) => (
          <button
            key={d}
            onClick={() => setPeriodDays(d)}
            className={
              "rounded-md px-2 py-0.5 font-semibold " +
              (periodDays === d ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600")
            }
          >
            {d === 365 ? "12m" : `${d}d`}
          </button>
        ))}
      </div>
    </>
  );
}

function InsightSection<T>({
  kind,
  periodDays,
  render,
}: {
  kind: InsightKindSlug;
  periodDays: number;
  render: (payload: T) => ReactNode;
}) {
  const [generating, setGenerating] = useState(false);
  const report = useApi(() => advancedInsightsApi.get<T>(kind, { periodDays }), [kind, periodDays]);

  async function generate() {
    setGenerating(true);
    try {
      await advancedInsightsApi.generate<T>(kind, { periodDays });
      await report.refresh();
      toast.success("Report updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  const r = report.data?.report ?? null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[11px] text-slate-400">
          {r ? (
            <>
              Generated {new Date(r.generatedAt).toLocaleString()}
              <span
                className={
                  "ml-2 rounded-full px-2 py-0.5 font-semibold " +
                  (r.source === "ai" ? "bg-blue-100 text-blue-700" : "bg-slate-200 text-slate-600")
                }
              >
                {r.source === "ai" ? "AI" : "Computed"}
              </span>
            </>
          ) : (
            "No report yet"
          )}
        </div>
        <button
          onClick={generate}
          disabled={generating}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {r ? "Regenerate" : "Generate"}
        </button>
      </div>

      {report.loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading…</div>
      ) : !r ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
          <Sparkles className="h-6 w-6 text-slate-400" />
          <p className="mt-2 max-w-sm text-xs text-slate-500">
            Generate this report to see AI-driven analysis of your business data.
          </p>
        </div>
      ) : (
        render(r.payload as T)
      )}
    </div>
  );
}

function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      {title && <h3 className="mb-3 text-sm font-semibold text-slate-900">{title}</h3>}
      {children}
    </section>
  );
}

function Bullets({ items, color }: { items: string[]; color: string }) {
  if (!items?.length) return <p className="text-xs text-slate-500">Nothing to show.</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((s, i) => (
        <li key={i} className="flex gap-2 text-[12px] leading-snug text-slate-700">
          <span className={"mt-1 h-1.5 w-1.5 shrink-0 rounded-full " + color} />
          {s}
        </li>
      ))}
    </ul>
  );
}

function ActionList({
  actions,
}: {
  actions: Array<{ title: string; detail: string; priority: string; link?: string }>;
}) {
  if (!actions?.length) return <p className="text-xs text-slate-500">Nothing urgent right now.</p>;
  return (
    <ul className="space-y-2">
      {actions.map((a, i) => (
        <li key={i} className="rounded-lg border border-slate-200 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-[12.5px] font-semibold text-slate-900">
              {a.link ? (
                <a href={a.link} className="hover:text-blue-700 hover:underline">
                  {a.title}
                </a>
              ) : (
                a.title
              )}
            </div>
            <span className={"shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold " + (PRIORITY_STYLES[a.priority] ?? PRIORITY_STYLES.medium)}>
              {a.priority}
            </span>
          </div>
          {a.detail && <p className="mt-1 text-[11.5px] leading-snug text-slate-600">{a.detail}</p>}
        </li>
      ))}
    </ul>
  );
}

// ---- per-kind renderers ----

function renderHealth(p: HealthPayload) {
  const color =
    p.score >= 80 ? "text-emerald-600" : p.score >= 60 ? "text-amber-600" : "text-rose-600";
  return (
    <>
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel>
          <div className="flex flex-col items-center justify-center py-2">
            <div className={"text-5xl font-bold " + color}>{p.score}</div>
            <div className="mt-1 text-xs text-slate-500">out of 100 · grade {p.grade}</div>
          </div>
        </Panel>
        <div className="lg:col-span-2">
          <Panel title="Score breakdown">
            <div className="space-y-2.5">
              {p.subscores.map((s) => (
                <div key={s.key}>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-slate-700">{s.label}</span>
                    <span className="text-slate-500">{s.score}/100 · {s.weight}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
                    <div
                      className={"h-1.5 rounded-full " + (s.score >= 70 ? "bg-emerald-500" : s.score >= 45 ? "bg-amber-500" : "bg-rose-500")}
                      style={{ width: `${s.score}%` }}
                    />
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{s.detail}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
      <Panel title="Summary">
        <p className="text-[13px] leading-relaxed text-slate-700">{p.summary}</p>
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Strengths"><Bullets items={p.strengths} color="bg-emerald-400" /></Panel>
        <Panel title="Risks"><Bullets items={p.risks} color="bg-rose-400" /></Panel>
      </div>
      <Panel title="Recommended actions"><ActionList actions={p.actions} /></Panel>
    </>
  );
}

function renderActions(p: ActionCenterPayload) {
  return (
    <>
      <Panel>
        <div className="flex items-center gap-2 text-[13px] text-slate-700">
          <Activity className="h-4 w-4 text-blue-500" />
          {p.summary}
        </div>
        <div className="mt-2 flex gap-2 text-[11px]">
          <span className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-700">{p.counts.high} high</span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-700">{p.counts.medium} medium</span>
          <span className="rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-600">{p.counts.low} low</span>
        </div>
      </Panel>
      <Panel title="Your priorities"><ActionList actions={p.actions} /></Panel>
    </>
  );
}

function renderCoach(p: CoachPayload) {
  return (
    <>
      <Panel title="This week's briefing">
        <p className="text-[13px] leading-relaxed text-slate-700">{p.summary}</p>
      </Panel>
      <Panel title="Growth plays">
        <ul className="space-y-2">
          {p.plays.map((play, i) => (
            <li key={i} className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-slate-900">{play.title}</span>
                <div className="flex gap-1 text-[10px]">
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 font-semibold text-blue-700">impact: {play.impact}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">effort: {play.effort}</span>
                </div>
              </div>
              <p className="mt-1 text-[11.5px] text-slate-600"><strong>Why:</strong> {play.why}</p>
              <p className="text-[11.5px] text-slate-600"><strong>How:</strong> {play.how}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function renderReputation(p: ReputationPayload) {
  const sevColor =
    p.severity === "critical" ? "text-rose-600" : p.severity === "warning" ? "text-amber-600" : "text-emerald-600";
  return (
    <>
      <Panel>
        <div className="flex items-center gap-2">
          <ShieldAlert className={"h-5 w-5 " + sevColor} />
          <span className={"text-sm font-semibold uppercase " + sevColor}>{p.severity}</span>
        </div>
        <p className="mt-1 text-[13px] text-slate-700">{p.summary}</p>
        <div className="mt-2 text-[11px] text-slate-500">
          Rating trend: {p.ratingTrend.previous.toFixed(2)}★ → {p.ratingTrend.current.toFixed(2)}★{" "}
          ({p.ratingTrend.delta >= 0 ? "+" : ""}{p.ratingTrend.delta.toFixed(2)})
        </div>
      </Panel>
      <Panel title="Detected risks">
        <ActionList actions={p.risks.map((r) => ({ ...r, priority: r.severity }))} />
      </Panel>
    </>
  );
}

function renderWebsite(p: WebsiteAuditPayload) {
  return (
    <>
      <Panel>
        <div className="text-[13px] text-slate-700">{p.summary}</div>
        {p.url && (
          <a href={p.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-blue-600 hover:underline">
            {p.url}
          </a>
        )}
      </Panel>
      {p.wins.length > 0 && (
        <Panel title="What's working"><Bullets items={p.wins} color="bg-emerald-400" /></Panel>
      )}
      <Panel title="Issues to fix">
        <ActionList actions={p.issues.map((i) => ({ ...i, priority: i.severity }))} />
      </Panel>
    </>
  );
}

function renderPhotos(p: PhotoPayload) {
  return (
    <>
      <Panel>
        <div className="text-[13px] text-slate-700">{p.summary}</div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {p.coverage.map((c) => (
            <div key={c.key} className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] font-semibold text-slate-700">{c.label}</div>
              <div className={"mt-1 text-lg font-bold " + (c.ok ? "text-emerald-600" : "text-amber-600")}>
                {c.have}<span className="text-xs font-normal text-slate-400"> / {c.target}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Recommendations"><Bullets items={p.recommendations} color="bg-blue-400" /></Panel>
      <p className="px-1 text-[10px] text-slate-400">{p.note}</p>
    </>
  );
}

function renderCalendar(p: CalendarPayload) {
  const weeks = [1, 2, 3, 4];
  return (
    <>
      <Panel><div className="text-[13px] text-slate-700">{p.summary}</div></Panel>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {weeks.map((w) => (
          <Panel key={w} title={`Week ${w}`}>
            <ul className="space-y-2">
              {p.items.filter((it) => it.week === w).map((it, i) => (
                <li key={i} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-700">{it.channel}</span>
                    <span className="text-[9px] text-slate-400">{it.type}</span>
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-slate-800">{it.title}</div>
                  <div className="text-[11px] text-slate-500">{it.idea}</div>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  );
}
