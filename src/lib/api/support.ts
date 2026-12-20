/**
 * Typed client for the tenant-facing support desk.
 */

import { apiFetch } from "@/lib/fetcher";

export type TicketStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
export type TicketAuthorType = "TENANT" | "SUPER_ADMIN" | "SYSTEM";

export interface TicketSummary {
  id: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: string | null;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
}

export interface TicketMessage {
  id: string;
  authorType: TicketAuthorType;
  authorId: string | null;
  body: string;
  createdAt: string;
}

export interface TicketDetail extends TicketSummary {
  tenantName: string | null;
  messages: TicketMessage[];
}

export interface TicketPage {
  items: TicketSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

const base = "/api/private/support";

export const supportApi = {
  list: (page = 1) => apiFetch<TicketPage>(`${base}?page=${page}`).then((r) => r.data),
  get: (id: string) => apiFetch<TicketDetail>(`${base}/${id}`).then((r) => r.data),
  create: (body: { subject: string; message: string; priority?: TicketPriority; category?: string }) =>
    apiFetch<TicketDetail>(base, { method: "POST", body: JSON.stringify(body) }).then((r) => r.data),
  reply: (id: string, body: string) =>
    apiFetch<TicketDetail>(`${base}/${id}/reply`, { method: "POST", body: JSON.stringify({ body }) }).then((r) => r.data),
};
