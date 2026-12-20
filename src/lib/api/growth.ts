/**
 * Typed client for advanced AI insights + competitor intelligence.
 */

import { apiFetch } from "@/lib/fetcher";

export type InsightKindSlug =
  | "health-score"
  | "action-center"
  | "business-coach"
  | "photo-analysis"
  | "marketing-calendar"
  | "website-audit"
  | "reputation";

export interface InsightReport<T = unknown> {
  kind: string;
  payload: T;
  source: "ai" | "heuristic";
  sampleSize: number;
  generatedAt: string;
  periodDays: number;
  locationId: string | null;
}

// ---- Payload shapes (mirror the service outputs) ----

export interface HealthPayload {
  score: number;
  grade: string;
  subscores: Array<{ key: string; label: string; score: number; weight: number; detail: string }>;
  summary: string;
  strengths: string[];
  risks: string[];
  actions: Array<{ title: string; detail: string; priority: "high" | "medium" | "low" }>;
}

export interface ActionCenterPayload {
  summary: string;
  actions: Array<{ title: string; detail: string; priority: "high" | "medium" | "low"; link: string }>;
  counts: { high: number; medium: number; low: number };
}

export interface CoachPayload {
  summary: string;
  plays: Array<{ title: string; why: string; how: string; effort: string; impact: string }>;
}

export interface PhotoPayload {
  totalPhotos: number;
  coverage: Array<{ key: string; label: string; have: number; target: number; ok: boolean }>;
  summary: string;
  recommendations: string[];
  note: string;
}

export interface CalendarPayload {
  summary: string;
  items: Array<{ week: number; channel: string; type: string; title: string; idea: string }>;
}

export interface WebsiteAuditPayload {
  url: string | null;
  reachable: boolean;
  summary: string;
  issues: Array<{ title: string; detail: string; severity: "high" | "medium" | "low" }>;
  wins: string[];
  signals: Record<string, unknown>;
}

export interface ReputationPayload {
  severity: "critical" | "warning" | "ok";
  risks: Array<{ title: string; detail: string; severity: "high" | "medium" | "low" }>;
  ratingTrend: { current: number; previous: number; delta: number };
  negativeUnanswered: number;
  newFeedback: number;
  summary: string;
}

const base = "/api/private/ai/insights";

export const advancedInsightsApi = {
  get: <T = unknown>(kind: InsightKindSlug, q: { periodDays?: number; locationId?: string } = {}) => {
    const url = new URL(`${base}/${kind}`, window.location.origin);
    if (q.periodDays) url.searchParams.set("periodDays", String(q.periodDays));
    if (q.locationId) url.searchParams.set("locationId", q.locationId);
    return apiFetch<{ report: InsightReport<T> | null }>(url.pathname + url.search).then((r) => r.data);
  },
  generate: <T = unknown>(kind: InsightKindSlug, body: { periodDays?: number; locationId?: string } = {}) =>
    apiFetch<{ report: InsightReport<T> }>(`${base}/${kind}`, {
      method: "POST",
      body: JSON.stringify(body),
    }).then((r) => r.data),
};

// ---- Competitors ----

export interface CompetitorDto {
  id: string;
  name: string;
  placeId: string | null;
  address: string | null;
  city: string | null;
  primaryType: string | null;
  website: string | null;
  rating: number | null;
  reviewCount: number | null;
  note: string | null;
  lastFetchedAt: string | null;
  createdAt: string;
}

export interface CompetitorAnalysisPayload {
  you: { name: string; rating: number | null; reviewCount: number | null };
  competitors: Array<{ name: string; rating: number | null; reviewCount: number | null }>;
  ranking: {
    byRating: Array<{ name: string; isYou: boolean; rating: number | null; reviewCount: number | null }>;
    byReviews: Array<{ name: string; isYou: boolean; rating: number | null; reviewCount: number | null }>;
    yourRatingRank: number | null;
    yourVolumeRank: number | null;
    totalCompared: number;
  };
  summary: string;
  opportunities: string[];
  threats: string[];
  placesEnabled: boolean;
}

const cbase = "/api/private/ai/competitors";

export const competitorsApi = {
  list: () => apiFetch<{ items: CompetitorDto[]; total: number }>(cbase).then((r) => r.data),
  create: (body: {
    name: string;
    placeId?: string;
    city?: string;
    address?: string;
    website?: string;
    rating?: number;
    reviewCount?: number;
    note?: string;
  }) => apiFetch<CompetitorDto>(cbase, { method: "POST", body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: string) =>
    apiFetch<{ deleted: true }>(`${cbase}/${id}`, { method: "DELETE" }).then((r) => r.data),
  refresh: (id: string) =>
    apiFetch<CompetitorDto>(`${cbase}/${id}/refresh`, { method: "POST" }).then((r) => r.data),
  getAnalysis: (periodDays = 90) =>
    apiFetch<{ report: InsightReport<CompetitorAnalysisPayload> | null }>(
      `${cbase}/analysis?periodDays=${periodDays}`,
    ).then((r) => r.data),
  generateAnalysis: (periodDays = 90) =>
    apiFetch<{ report: InsightReport<CompetitorAnalysisPayload> }>(`${cbase}/analysis`, {
      method: "POST",
      body: JSON.stringify({ periodDays }),
    }).then((r) => r.data),
};
