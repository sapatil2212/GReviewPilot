/**
 * Typed client for the AI Content Studio.
 */

import { apiFetch } from "@/lib/fetcher";

export type ContentKind =
  | "BUSINESS_DESCRIPTION"
  | "FAQ"
  | "SEO_CONTENT"
  | "BLOG_POST"
  | "SOCIAL_CAPTION"
  | "MARKETING_IDEA"
  | "HEADLINE"
  | "CUSTOM";

export interface ContentDraftDto {
  id: string;
  kind: ContentKind;
  title: string | null;
  prompt: string | null;
  output: string;
  meta: unknown;
  source: string;
  pinned: boolean;
  createdAt: string;
}

export interface ContentPageDto {
  items: ContentDraftDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

const base = "/api/private/ai/content";

export const contentApi = {
  list: (q: { kind?: ContentKind; page?: number; pageSize?: number } = {}) => {
    const url = new URL(base, window.location.origin);
    if (q.kind) url.searchParams.set("kind", q.kind);
    if (q.page) url.searchParams.set("page", String(q.page));
    if (q.pageSize) url.searchParams.set("pageSize", String(q.pageSize));
    return apiFetch<ContentPageDto>(url.pathname + url.search).then((r) => r.data);
  },
  generate: (body: { kind: ContentKind; brief?: string; tone?: string; keywords?: string[] }) =>
    apiFetch<ContentDraftDto>(base, { method: "POST", body: JSON.stringify(body) }).then((r) => r.data),
  setPinned: (id: string, pinned: boolean) =>
    apiFetch<ContentDraftDto>(`${base}/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ pinned }),
    }).then((r) => r.data),
  remove: (id: string) =>
    apiFetch<{ deleted: true }>(`${base}/${id}`, { method: "DELETE" }).then((r) => r.data),
};
