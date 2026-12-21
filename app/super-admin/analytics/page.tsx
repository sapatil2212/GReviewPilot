"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  TrendingUp,
  Sparkles,
  RefreshCw,
  Star,
  Globe2,
  Shield,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { toast } from "sonner";

interface AnalyticsResponse {
  stats: {
    ratingBreakdown: Array<{ stars: number; count: number }>;
    googleAccountsByStatus: Record<string, number>;
    sslStatusBreakdown: Record<string, number>;
    tenantsByStatus: Record<string, number>;
    overview: {
      totalTenants: number;
      totalUsers: number;
      totalLocations: number;
      totalReviews: number;
      repliedReviewsCount: number;
      totalGoogleAccounts: number;
      totalPosts: number;
      totalQrCodes: number;
      totalQrScans: number;
      totalSites: number;
      totalAiReplies: number;
      totalCampaigns: number;
    };
  };
  analytics: {
    timeSeries: Array<{ date: string; tenants: number; reviews: number; users: number }>;
    totals30Days: {
      newTenants: number;
      newReviews: number;
      newUsers: number;
    };
  };
}

export default function SuperAdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/super-admin/stats", { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      } else {
        toast.error(json.error?.message || "Failed to load analytics");
      }
    } catch {
      toast.error("Failed to connect to super admin analytics API");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading || !data) {
    return (
      <div className="flex h-96 w-full items-center justify-center text-slate-400 gap-3 text-xs">
        <RefreshCw className="h-5 w-5 animate-spin text-blue-500" />
        <span>Loading Real-Time Platform Analytics…</span>
      </div>
    );
  }

  const { stats, analytics } = data;
  const replyRate = Math.round(
    (stats.overview.repliedReviewsCount / Math.max(1, stats.overview.totalReviews)) * 100,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-400" />
            <span>Platform Analytics &amp; Trends</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Live database telemetry across signups, review syncs, ratings, integrations, and module adoption.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAnalytics()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 30-day Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="New Workspaces (30d)" value={analytics.totals30Days.newTenants} sub={`${stats.overview.totalTenants} total`} />
        <StatCard label="New Users (30d)" value={analytics.totals30Days.newUsers} sub={`${stats.overview.totalUsers} total`} />
        <StatCard label="Reviews Synced (30d)" value={analytics.totals30Days.newReviews} sub={`${stats.overview.totalReviews} total`} />
        <StatCard label="Overall Reply Rate" value={`${replyRate}%`} sub={`${stats.overview.repliedReviewsCount} replied`} />
      </div>

      {/* 30-day Time Series */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl">
        <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
          <TrendingUp className="h-4 w-4 text-blue-400" />
          <span>30-Day Activity Trend</span>
        </h2>
        <p className="text-xs text-slate-400 mb-5">Daily workspaces created, user signups, and reviews synced</p>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics.timeSeries}>
              <defs>
                <linearGradient id="anaReviews" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="anaUsers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="anaTenants" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "12px",
                  color: "#fff",
                }}
              />
              <Area type="monotone" dataKey="reviews" name="Reviews" stroke="#3b82f6" fill="url(#anaReviews)" />
              <Area type="monotone" dataKey="users" name="Users" stroke="#8b5cf6" fill="url(#anaUsers)" />
              <Area type="monotone" dataKey="tenants" name="Workspaces" stroke="#10b981" fill="url(#anaTenants)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Rating & Module Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
            <Star className="h-4 w-4 text-amber-400 fill-amber-400" />
            <span>Google Review Star Rating Distribution</span>
          </h2>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.ratingBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="stars" stroke="#64748b" fontSize={11} tickFormatter={(v: number | string) => `${v} Stars`} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "12px",
                    color: "#fff",
                  }}
                />
                <Bar dataKey="count" name="Reviews" fill="#f59e0b" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-2">
            <Sparkles className="h-4 w-4 text-purple-400" />
            <span>Module Activity</span>
          </h2>

          <MetricRow label="Managed Locations" value={stats.overview.totalLocations} />
          <MetricRow label="AI Reply Drafts" value={stats.overview.totalAiReplies} />
          <MetricRow label="Google Posts" value={stats.overview.totalPosts} />
          <MetricRow label="QR Codes Created" value={stats.overview.totalQrCodes} />
          <MetricRow label="QR Scans Registered" value={stats.overview.totalQrScans} accent="text-emerald-400" />
          <MetricRow label="Published Websites" value={stats.overview.totalSites} accent="text-blue-400" />
          <MetricRow label="Review Campaigns" value={stats.overview.totalCampaigns} />
        </div>
      </div>

      {/* Integration & SSL Health Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-amber-400" />
            <span>Google Business Account Statuses</span>
          </h3>
          {Object.keys(stats.googleAccountsByStatus).length === 0 ? (
            <p className="text-xs text-slate-500">No Google Business accounts connected yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {Object.entries(stats.googleAccountsByStatus).map(([status, count]) => (
                <div key={status} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 flex items-center justify-between">
                  <span className="text-slate-400">{status}</span>
                  <span className="font-bold text-white">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <span>Custom Domain SSL Statuses</span>
          </h3>
          {Object.keys(stats.sslStatusBreakdown).length === 0 ? (
            <p className="text-xs text-slate-500">No custom site domains configured yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {Object.entries(stats.sslStatusBreakdown).map(([status, count]) => (
                <div key={status} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 flex items-center justify-between">
                  <span className="text-slate-400">{status}</span>
                  <span className="font-bold text-white">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="mt-1.5 text-2xl font-bold text-white">{value}</div>
      <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}

function MetricRow({ label, value, accent = "text-white" }: { label: string; value: number; accent?: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
      <span className="text-slate-300">{label}</span>
      <span className={`font-bold text-sm ${accent}`}>{value.toLocaleString()}</span>
    </div>
  );
}
