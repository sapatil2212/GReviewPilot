/**
 * Typed client for Reports.
 */

import { apiFetch } from "@/lib/fetcher";

export type ReportKind = "BUSINESS" | "REVIEW" | "AI" | "MONTHLY" | "EXECUTIVE" | "PERFORMANCE";

export type ReportSection =
  | { title: string; type: "kpis"; items: Array<{ label: string; value: string }> }
  | { title: string; type: "table"; columns: string[]; rows: string[][] }
  | { title: string; type: "text"; body: string }
  | { title: string; type: "list"; items: string[] };

export interface ReportPayload {
  title: string;
  kind: ReportKind;
  businessName: string;
  plan: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  sections: ReportSection[];
}

export interface ReportListItem {
  id: string;
  kind: ReportKind;
  title: string;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
}

export interface ReportDetail {
  id: string;
  kind: ReportKind;
  title: string;
  payload: ReportPayload;
  createdAt: string;
}

export interface ReportPage {
  items: ReportListItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

const base = "/api/private/reports";

export const reportsApi = {
  list: (q: { kind?: ReportKind; page?: number } = {}) => {
    const url = new URL(base, window.location.origin);
    if (q.kind) url.searchParams.set("kind", q.kind);
    if (q.page) url.searchParams.set("page", String(q.page));
    return apiFetch<ReportPage>(url.pathname + url.search).then((r) => r.data);
  },
  generate: (body: { kind: ReportKind; periodDays?: number; locationId?: string }) =>
    apiFetch<ReportDetail>(base, { method: "POST", body: JSON.stringify(body) }).then((r) => r.data),
  get: (id: string) => apiFetch<ReportDetail>(`${base}/${id}`).then((r) => r.data),
  remove: (id: string) =>
    apiFetch<{ deleted: true }>(`${base}/${id}`, { method: "DELETE" }).then((r) => r.data),
  exportUrl: (id: string, format: "pdf" | "csv") => `${base}/${id}/export?format=${format}`,
};
