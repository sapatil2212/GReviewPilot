/**
 * Typed client for the workspace-wide lead pipeline.
 */

import { apiFetch } from "@/lib/fetcher";

export type LeadStatus = "NEW" | "READ" | "REPLIED" | "SPAM" | "ARCHIVED";

export interface LeadDto {
  id: string;
  formId: string;
  formName: string | null;
  siteName: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  status: LeadStatus;
  source: string | null;
  assignedToId: string | null;
  followUpAt: string | null;
  pagePath: string | null;
  referrer: string | null;
  spamScore: number | null;
  noteCount: number;
  createdAt: string;
  readAt: string | null;
}

export interface LeadNoteDto {
  id: string;
  body: string;
  authorId: string | null;
  createdAt: string;
}

export interface LeadDetailDto extends LeadDto {
  fields: Array<{ key: string; value: string }>;
  notes: LeadNoteDto[];
}

export interface LeadPageDto {
  items: LeadDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface LeadStatsDto {
  total: number;
  unread: number;
  unassigned: number;
  followUpsDue: number;
  sources: string[];
}

export interface LeadFilterQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: LeadStatus;
  assignedToId?: string;
  unassigned?: boolean;
  formId?: string;
  source?: string;
  followUpDue?: boolean;
  includeSpam?: boolean;
}

const base = "/api/private/leads";

function toParams(q: Record<string, unknown>): string {
  const url = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== "" && v !== false) url.set(k, String(v));
  }
  const s = url.toString();
  return s ? `?${s}` : "";
}

export const leadsApi = {
  list: (q: LeadFilterQuery = {}) =>
    apiFetch<LeadPageDto>(`${base}${toParams(q as Record<string, unknown>)}`).then((r) => r.data),
  stats: () => apiFetch<LeadStatsDto>(`${base}/stats`).then((r) => r.data),
  get: (id: string) => apiFetch<LeadDetailDto>(`${base}/${id}`).then((r) => r.data),
  update: (
    id: string,
    body: {
      status?: LeadStatus;
      assignedToId?: string | null;
      followUpAt?: string | null;
      source?: string | null;
    },
  ) => apiFetch<LeadDto>(`${base}/${id}`, { method: "PATCH", body: JSON.stringify(body) }).then((r) => r.data),
  addNote: (id: string, body: string) =>
    apiFetch<LeadNoteDto>(`${base}/${id}/notes`, { method: "POST", body: JSON.stringify({ body }) }).then((r) => r.data),
  removeNote: (id: string, noteId: string) =>
    apiFetch<{ deleted: true }>(`${base}/${id}/notes/${noteId}`, { method: "DELETE" }).then((r) => r.data),
  exportUrl: (q: Omit<LeadFilterQuery, "page" | "pageSize"> = {}) =>
    `${base}/export${toParams(q as Record<string, unknown>)}`,
};
