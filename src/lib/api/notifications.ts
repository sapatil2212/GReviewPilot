/**
 * Typed client for the in-app notification feed.
 *
 * Mirrors lib/api/ai.ts conventions: one method per route, every request
 * through apiFetch.
 */

import { apiFetch } from "@/lib/fetcher";

export type NotificationLevelDto = "INFO" | "SUCCESS" | "WARNING" | "CRITICAL";

export type NotificationTypeDto =
  | "NEW_REVIEW"
  | "NEGATIVE_REVIEW"
  | "REVIEW_REPLY_SENT"
  | "LEAD_RECEIVED"
  | "PRIVATE_FEEDBACK"
  | "SUBSCRIPTION_TRIAL_ENDING"
  | "SUBSCRIPTION_EXPIRED"
  | "SUBSCRIPTION_RENEWED"
  | "PLAN_CHANGED"
  | "USAGE_LIMIT"
  | "AI_RECOMMENDATION"
  | "AI_REPUTATION_ALERT"
  | "CAMPAIGN_COMPLETED"
  | "GOOGLE_SYNC_FAILED"
  | "GOOGLE_DISCONNECTED"
  | "TEAM_INVITE"
  | "SUPPORT_REPLY"
  | "BACKUP_READY"
  | "SYSTEM"
  | "ANNOUNCEMENT";

export interface NotificationDto {
  id: string;
  type: NotificationTypeDto;
  level: NotificationLevelDto;
  title: string;
  body: string | null;
  link: string | null;
  data: unknown;
  read: boolean;
  createdAt: string;
}

export interface NotificationFeedDto {
  items: NotificationDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  unread: number;
}

const base = "/api/private/notifications";

export const notificationsApi = {
  list: (q: { page?: number; pageSize?: number; unreadOnly?: boolean; type?: string } = {}) => {
    const url = new URL(base, window.location.origin);
    if (q.page) url.searchParams.set("page", String(q.page));
    if (q.pageSize) url.searchParams.set("pageSize", String(q.pageSize));
    if (q.unreadOnly) url.searchParams.set("unreadOnly", "true");
    if (q.type) url.searchParams.set("type", q.type);
    return apiFetch<NotificationFeedDto>(url.pathname + url.search).then((r) => r.data);
  },

  unreadCount: () =>
    apiFetch<{ unread: number }>(`${base}/unread-count`).then((r) => r.data),

  markRead: (ids: string[]) =>
    apiFetch<{ updated: number }>(`${base}/read`, {
      method: "POST",
      body: JSON.stringify({ ids }),
    }).then((r) => r.data),

  markAllRead: () =>
    apiFetch<{ updated: number }>(`${base}/read`, {
      method: "POST",
      body: JSON.stringify({ all: true }),
    }).then((r) => r.data),

  dismiss: (id: string) =>
    apiFetch<{ ok: true }>(`${base}/${id}`, { method: "DELETE" }).then((r) => r.data),

  clearRead: () =>
    apiFetch<{ removed: number }>(base, { method: "DELETE" }).then((r) => r.data),
};
