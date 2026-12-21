"use client";

/**
 * /dashboard — Overview with real analytics KPIs + charts.
 *
 * Data refreshes silently every LIVE_INTERVAL_MS while the tab is visible,
 * so the numbers and charts track new reviews without a page reload. Previous
 * data stays on screen while a refresh is in flight (no skeleton flash), and
 * state is only replaced when the payload actually changed, so charts only
 * re-animate when there is something new to show.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  Star,
  MessageSquare,
  MapPin,
  QrCode,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Pause,
  Play,
  BarChart3,
  AreaChart as AreaIcon,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  Bar,
  Brush,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { analyticsApi } from "@/lib/api";
import type { AnalyticsOverviewDto, ReviewAnalyticsDto } from "@/lib/api";

const PERIODS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "12 months" },
];

const LIVE_INTERVAL_MS = 30_000;

const RATING_COLORS = ["#ef4444", "#f97316", "#eab308", "#84cc16", "#22c55e"];

type Grain = "day" | "week" | "month";

/** Mirrors `resolveRange` in src/server/validators/analytics.schema.ts. */
function grainFor(periodDays: number): Grain {
  return periodDays <= 31 ? "day" : periodDays <= 120 ? "week" : "month";
}

// ------------------------------------------------------------------
// Live data hook
// ------------------------------------------------------------------

function useLiveData<T>(loader: () => Promise<T>, deps: unknown[], live: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const lastJson = useRef<string>("");
  const gen = useRef(0);

  const load = useCallback(async (silent: boolean) => {
    const my = ++gen.current;
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await loaderRef.current();
      if (my !== gen.current) return;
      const json = JSON.stringify(result);
      if (json !== lastJson.current) {
        lastJson.current = json;
        setData(result);
      }
      setUpdatedAt(Date.now());
    } catch {
      // Keep showing the last good data; the next tick retries.
    } finally {
      if (my === gen.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Initial / dependency-change load.
  useEffect(() => {
    lastJson.current = "";
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Background polling while visible.
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, LIVE_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, load]);

  return { data, loading: loading && data === null, refreshing, updatedAt, refresh: () => load(true) };
}

// ------------------------------------------------------------------
// Page
// ------------------------------------------------------------------

export default function DashboardOverviewPage() {
  const [period, setPeriod] = useState(30);
  const [live, setLive] = useState(true);

  const overview = useLiveData(() => analyticsApi.overview(period), [period], live);
  const reviews = useLiveData(() => analyticsApi.reviews(period), [period], live);
  const funnel = useLiveData(() => analyticsApi.funnel(period), [period], live);

  const o = overview.data;
  const refreshing = overview.refreshing || reviews.refreshing || funnel.refreshing;
  const updatedAt = Math.max(overview.updatedAt ?? 0, reviews.updatedAt ?? 0) || null;

  function refreshAll() {
    void overview.refresh();
    void reviews.refresh();
    void funnel.refresh();
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Overview</h2>
          <p className="text-[11px] text-slate-500">Your reputation at a glance</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LiveBadge live={live} refreshing={refreshing} updatedAt={updatedAt} />
          <button
            onClick={() => setLive((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
            title={live ? "Pause live updates" : "Resume live updates"}
          >
            {live ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {live ? "Pause" : "Resume"}
          </button>
          <button
            onClick={refreshAll}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            title="Refresh now"
            aria-label="Refresh now"
          >
            <RefreshCw className={"h-3.5 w-3.5 " + (refreshing ? "animate-spin" : "")} />
          </button>
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={
                  "rounded-md px-2 py-1 text-[11px] font-semibold transition " +
                  (period === p.value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50")
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI cards: review-related only */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <StatCard icon={MessageSquare} label="Total reviews" accent="blue" loading={!o}
          value={o ? <AnimatedNumber value={o.totalReviews} /> : null}
          delta={o?.reviewGrowth.pct} sub={o ? `${o.reviewGrowth.current} in period` : undefined} />
        <StatCard icon={MapPin} label="Active locations" accent="emerald" loading={!o}
          value={o ? <AnimatedNumber value={o.activeLocations} /> : null} />
        <StatCard icon={QrCode} label="QR scans" accent="violet" loading={!o}
          value={o ? <AnimatedNumber value={o.qrScans} /> : null} />
      </div>
      {/* Charts row */}
      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <ReviewVolumeCard
          loading={reviews.loading}
          series={reviews.data?.series ?? []}
          period={period}
          live={live}
        />
        <RatingDistributionCard
          loading={reviews.loading}
          distribution={reviews.data?.distribution ?? []}
          overview={o}
        />
      </div>

      {/* Funnel + top locations */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <h3 className="mb-2.5 text-[13px] font-semibold text-slate-900">Review funnel</h3>
          {funnel.loading ? (
            <div className="h-40"><ChartSkeleton /></div>
          ) : (
            <div className="space-y-2">
              {(funnel.data?.steps ?? []).map((s, i) => {
                const max = funnel.data?.steps[0]?.value || 1;
                const pct = Math.round((s.value / max) * 100);
                return (
                  <div key={s.step}>
                    <div className="mb-0.5 flex justify-between text-[11px]">
                      <span className="font-medium text-slate-600">{s.step}</span>
                      <span className="font-semibold text-slate-900">{s.value}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <GrowBar pct={pct} className="bg-gradient-to-r from-blue-500 to-indigo-500" style={{ opacity: 1 - i * 0.12 }} />
                    </div>
                  </div>
                );
              })}
              <div className="pt-1 text-[11px] text-slate-500">
                Conversion: <b className="text-slate-800">{funnel.data?.conversionPct}%</b>
                {" · "}
                {funnel.data?.privateFeedback} private feedback captured
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <h3 className="mb-2.5 text-[13px] font-semibold text-slate-900">Top locations</h3>
          {reviews.loading ? (
            <div className="h-40"><ChartSkeleton /></div>
          ) : (reviews.data?.byLocation.length ?? 0) === 0 ? (
            <div className="h-32"><ChartEmpty /></div>
          ) : (
            <ul className="space-y-2">
              {reviews.data!.byLocation.slice(0, 6).map((l) => (
                <li key={l.locationId} className="flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-800">{l.name}</div>
                    <div className="text-[11px] text-slate-500">{l.city}</div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-0.5 text-amber-600">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {l.averageRating}
                    </span>
                    <span className="font-semibold text-slate-900">{l.count}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Live badge
// ------------------------------------------------------------------

function LiveBadge({ live, refreshing, updatedAt }: { live: boolean; refreshing: boolean; updatedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const ago = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null;
  const agoLabel = ago === null ? "—" : ago < 5 ? "just now" : ago < 60 ? `${ago}s ago` : `${Math.floor(ago / 60)}m ago`;
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-500">
      <span className="relative flex h-2 w-2">
        {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
        <span className={"relative inline-flex h-2 w-2 rounded-full " + (live ? "bg-emerald-500" : "bg-slate-300")} />
      </span>
      <span className="font-semibold text-slate-700">{live ? "Live" : "Paused"}</span>
      <span>· {refreshing ? "updating…" : `updated ${agoLabel}`}</span>
    </span>
  );
}

// ------------------------------------------------------------------
// KPI card
// ------------------------------------------------------------------

const ACCENTS: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
  rose: "bg-rose-50 text-rose-600",
};

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  delta,
  accent,
  loading,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: string;
  delta?: number;
  accent: keyof typeof ACCENTS;
  loading?: boolean;
}) {
  return (
    <div className="group rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-300">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-slate-500">{label}</span>
        <span className={"flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition group-hover:scale-110 " + ACCENTS[accent]}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        {loading ? (
          <span className="my-1 h-5 w-12 animate-pulse rounded bg-slate-100" />
        ) : (
          <span className="text-xl font-bold leading-tight tracking-tight text-slate-900 tabular-nums">{value}</span>
        )}
        {typeof delta === "number" && !loading && (
          <span
            className={
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[10px] font-semibold " +
              (delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")
            }
          >
            {delta >= 0 ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
            {Math.abs(delta)}%
          </span>
        )}
      </div>
      {sub && <div className="truncate text-[10.5px] text-slate-400">{sub}</div>}
    </div>
  );
}

/** Counts from the previous value to the new one. */
function AnimatedNumber({ value, decimals = 0, suffix = "" }: { value: number; decimals?: number; suffix?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    const duration = 700;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(begin + (value - begin) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value]);
  return (
    <>
      {shown.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </>
  );
}

// ------------------------------------------------------------------
// Review volume
// ------------------------------------------------------------------

type Metric = "both" | "count" | "rating";
type Style = "area" | "bar";

interface Point {
  bucket: string;
  count: number;
  averageRating: number | null;
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Every bucket in the window, so days/weeks without reviews show as zero. */
function fillSeries(series: ReviewAnalyticsDto["series"], periodDays: number): Point[] {
  const grain = grainFor(periodDays);
  const now = new Date();
  const start = new Date(now.getTime() - periodDays * 86_400_000);
  const keys: string[] = [];

  if (grain === "day") {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    while (d <= now) {
      keys.push(isoDay(d));
      d.setUTCDate(d.getUTCDate() + 1);
    }
  } else if (grain === "week") {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
    while (d <= now) {
      keys.push(isoDay(d));
      d.setUTCDate(d.getUTCDate() + 7);
    }
  } else {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    while (d <= now) {
      keys.push(isoDay(d));
      d.setUTCMonth(d.getUTCMonth() + 1);
    }
  }

  const byKey = new Map(series.map((s) => [s.bucket, s]));
  // Union with server buckets so nothing is dropped if a timezone shifts a key.
  const all = Array.from(new Set([...keys, ...series.map((s) => s.bucket)])).sort();
  return all.map((k) => {
    const s = byKey.get(k);
    return { bucket: k, count: s?.count ?? 0, averageRating: s && s.count > 0 ? s.averageRating : null };
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatBucket(bucket: string, grain: Grain, long = false): string {
  const [y, m, d] = bucket.split("-").map(Number);
  const mon = MONTHS[(m ?? 1) - 1];
  if (grain === "month") return long ? `${mon} ${y}` : `${mon} ${String(y).slice(2)}`;
  if (grain === "week") return long ? `Week of ${d} ${mon} ${y}` : `${d} ${mon}`;
  return long ? `${d} ${mon} ${y}` : `${d} ${mon}`;
}

function ReviewVolumeCard({
  loading,
  series,
  period,
  live,
}: {
  loading: boolean;
  series: ReviewAnalyticsDto["series"];
  period: number;
  live: boolean;
}) {
  const [metric, setMetric] = useState<Metric>("both");
  const [style, setStyle] = useState<Style>("area");
  const grain = grainFor(period);
  const data = useMemo(() => fillSeries(series, period), [series, period]);

  const total = data.reduce((a, p) => a + p.count, 0);
  const peak = data.reduce<Point | null>((best, p) => (!best || p.count > best.count ? p : best), null);
  const avgPer = data.length ? total / data.length : 0;
  const unit = grain === "day" ? "day" : grain === "week" ? "week" : "month";
  const showCount = metric !== "rating";
  const showRating = metric !== "count";
  const hasAny = total > 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
            Review volume
            {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" title="Live" />}
          </h3>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-slate-500">
            <span><b className="text-slate-800">{total}</b> reviews</span>
            <span><b className="text-slate-800">{avgPer.toFixed(1)}</b> / {unit}</span>
            {peak && peak.count > 0 && (
              <span>peak <b className="text-slate-800">{peak.count}</b> on {formatBucket(peak.bucket, grain)}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Segmented
            value={metric}
            onChange={setMetric}
            options={[
              { value: "both", label: "Both" },
              { value: "count", label: "Reviews" },
              { value: "rating", label: "Rating" },
            ]}
          />
          <Segmented
            value={style}
            onChange={setStyle}
            options={[
              { value: "area", label: <AreaIcon className="h-3 w-3" />, title: "Area" },
              { value: "bar", label: <BarChart3 className="h-3 w-3" />, title: "Bars" },
            ]}
          />
        </div>
      </div>

      <div className="h-60">
        {loading ? (
          <ChartSkeleton />
        ) : !hasAny ? (
          <ChartEmpty />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="rvFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="bucket"
                tickFormatter={(v: string) => formatBucket(v, grain)}
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
                tickLine={false}
                axisLine={false}
                minTickGap={16}
              />
              <YAxis
                yAxisId="count"
                hide={!showCount}
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                yAxisId="rating"
                orientation="right"
                hide={!showRating}
                domain={[0, 5]}
                ticks={[1, 2, 3, 4, 5]}
                tick={{ fontSize: 10 }}
                stroke="#f59e0b"
                tickLine={false}
                axisLine={false}
                width={24}
              />
              <Tooltip
                cursor={{ stroke: "#cbd5e1", strokeDasharray: "3 3", fill: "rgba(148,163,184,0.08)" }}
                content={<VolumeTooltip grain={grain} />}
              />
              {showCount && avgPer > 0 && (
                <ReferenceLine
                  yAxisId="count"
                  y={avgPer}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  label={{ value: "avg", position: "insideTopLeft", fontSize: 9, fill: "#94a3b8" }}
                />
              )}
              {showCount &&
                (style === "area" ? (
                  <Area
                    yAxisId="count"
                    type="monotone"
                    dataKey="count"
                    name="Reviews"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    fill="url(#rvFill)"
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
                    animationDuration={900}
                  />
                ) : (
                  <Bar
                    yAxisId="count"
                    dataKey="count"
                    name="Reviews"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    animationDuration={900}
                  />
                ))}
              {showRating && (
                <Line
                  yAxisId="rating"
                  type="monotone"
                  dataKey="averageRating"
                  name="Avg rating"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 2, fill: "#f59e0b" }}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
                  connectNulls
                  animationDuration={1100}
                />
              )}
              {data.length > 14 && (
                <Brush
                  dataKey="bucket"
                  height={16}
                  travellerWidth={8}
                  stroke="#94a3b8"
                  fill="#f8fafc"
                  tickFormatter={(v: string) => formatBucket(v, grain)}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function VolumeTooltip({
  active,
  payload,
  grain,
}: {
  active?: boolean;
  payload?: Array<{ payload: Point }>;
  grain: Grain;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] shadow-sm">
      <div className="mb-0.5 font-semibold text-slate-800">{formatBucket(p.bucket, grain, true)}</div>
      <div className="flex items-center gap-1.5 text-slate-600">
        <span className="h-2 w-2 rounded-full bg-blue-500" /> {p.count} review{p.count === 1 ? "" : "s"}
      </div>
      <div className="flex items-center gap-1.5 text-slate-600">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        {p.averageRating === null ? "No rating" : `${p.averageRating.toFixed(1)} ★ average`}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Rating distribution
// ------------------------------------------------------------------

function RatingDistributionCard({
  loading,
  distribution,
  overview,
}: {
  loading: boolean;
  distribution: ReviewAnalyticsDto["distribution"];
  overview: AnalyticsOverviewDto | null;
}) {
  const [active, setActive] = useState<number | null>(null);

  // Always 5★ → 1★, even when a star has no reviews.
  const rows = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((star) => ({
        star,
        count: distribution.find((d) => d.star === star)?.count ?? 0,
      })),
    [distribution],
  );
  const total = rows.reduce((a, r) => a + r.count, 0);
  const weighted = total ? rows.reduce((a, r) => a + r.star * r.count, 0) / total : 0;
  const pieData = rows.filter((r) => r.count > 0);
  const activeRow = active !== null ? rows.find((r) => r.star === active) : undefined;
  const activePieIndex = activeRow ? pieData.findIndex((r) => r.star === activeRow.star) : -1;
  const positive = total ? Math.round(((rows[0]!.count + rows[1]!.count) / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-slate-900">Rating distribution</h3>
          <div className="mt-0.5 text-[11px] text-slate-500">
            <b className="text-emerald-600">{positive}%</b> positive (4–5★)
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-60"><ChartSkeleton /></div>
      ) : (
        <div className="flex flex-col items-center gap-3 sm:flex-row lg:flex-col xl:flex-row">
          {/* Donut */}
          <div className="relative h-36 w-36 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                {total === 0 ? (
                  <Pie data={[{ v: 1 }]} dataKey="v" innerRadius={44} outerRadius={62} fill="#f1f5f9" stroke="none" isAnimationActive={false} />
                ) : (
                  <Pie
                    data={pieData}
                    dataKey="count"
                    nameKey="star"
                    innerRadius={44}
                    outerRadius={62}
                    paddingAngle={pieData.length > 1 ? 2 : 0}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                    activeIndex={activePieIndex >= 0 ? activePieIndex : undefined}
                    activeShape={renderActiveSlice}
                    onMouseEnter={(_: unknown, i: number) => setActive(pieData[i]?.star ?? null)}
                    onMouseLeave={() => setActive(null)}
                    animationDuration={900}
                    animationEasing="ease-out"
                  >
                    {pieData.map((r) => (
                      <Cell
                        key={r.star}
                        fill={RATING_COLORS[r.star - 1]}
                        opacity={active === null || active === r.star ? 1 : 0.35}
                        style={{ transition: "opacity 200ms", cursor: "pointer" }}
                      />
                    ))}
                  </Pie>
                )}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              {activeRow ? (
                <>
                  <span className="text-lg font-bold text-slate-900">{total ? Math.round((activeRow.count / total) * 100) : 0}%</span>
                  <span className="text-[10px] text-slate-500">{activeRow.star}★ · {activeRow.count}</span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-0.5 text-lg font-bold text-slate-900">
                    {(overview?.averageRating ?? weighted).toFixed(1)}
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  </span>
                  <span className="text-[10px] text-slate-500">{total} reviews</span>
                </>
              )}
            </div>
          </div>

          {/* Bars */}
          <ul className="w-full flex-1 space-y-1.5">
            {rows.map((r) => {
              const pct = total ? Math.round((r.count / total) * 100) : 0;
              const dim = active !== null && active !== r.star;
              return (
                <li
                  key={r.star}
                  onMouseEnter={() => setActive(r.star)}
                  onMouseLeave={() => setActive(null)}
                  className={"flex cursor-pointer items-center gap-2 rounded-md px-1 py-0.5 text-[11px] transition " + (dim ? "opacity-40" : "hover:bg-slate-50")}
                >
                  <span className="flex w-7 items-center gap-0.5 font-semibold text-slate-700">
                    {r.star}
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <GrowBar pct={pct} style={{ background: RATING_COLORS[r.star - 1] }} />
                  </div>
                  <span className="w-8 text-right font-semibold tabular-nums text-slate-900">{r.count}</span>
                  <span className="w-8 text-right tabular-nums text-slate-400">{pct}%</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function renderActiveSlice(props: unknown) {
  const p = props as {
    cx: number;
    cy: number;
    innerRadius: number;
    outerRadius: number;
    startAngle: number;
    endAngle: number;
    fill: string;
  };
  return (
    <Sector
      cx={p.cx}
      cy={p.cy}
      innerRadius={p.innerRadius - 2}
      outerRadius={p.outerRadius + 5}
      startAngle={p.startAngle}
      endAngle={p.endAngle}
      fill={p.fill}
      cornerRadius={3}
    />
  );
}

// ------------------------------------------------------------------
// Small pieces
// ------------------------------------------------------------------

/** A bar that grows from 0 to `pct` on mount and animates on change. */
function GrowBar({ pct, className = "", style }: { pct: number; className?: string; style?: CSSProperties }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);
  return (
    <div
      className={"h-full rounded-full transition-[width] duration-700 ease-out " + className}
      style={{ ...style, width: `${w}%` }}
    />
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: ReactNode; title?: string }>;
}) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          title={o.title}
          className={
            "flex h-6 items-center rounded-md px-2 text-[10.5px] font-semibold transition " +
            (value === o.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ChartSkeleton() {
  return <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />;
}
function ChartEmpty() {
  return (
    <div className="flex h-full items-center justify-center text-xs text-slate-400">
      No data for this period yet
    </div>
  );
}
