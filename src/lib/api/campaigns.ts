/**
 * Typed client for review campaigns.
 */

import { apiFetch } from "@/lib/fetcher";

export type CampaignChannel = "EMAIL" | "SMS" | "WHATSAPP" | "QR";
export type CampaignStatus = "DRAFT" | "SCHEDULED" | "SENDING" | "SENT" | "PAUSED" | "CANCELLED";
export type RecipientStatus = "PENDING" | "QUEUED" | "SENT" | "FAILED" | "CLICKED" | "CONVERTED" | "UNSUBSCRIBED";

export interface CampaignDto {
  id: string;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  subject: string | null;
  message: string;
  locationId: string | null;
  scheduledAt: string | null;
  sentAt: string | null;
  recipientCount: number;
  sentCount: number;
  clickCount: number;
  conversionCount: number;
  failedCount: number;
  createdAt: string;
}

export interface CampaignRecipientDto {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  status: RecipientStatus;
  link: string;
  waLink: string | null;
  sentAt: string | null;
  clickedAt: string | null;
  convertedAt: string | null;
}

export interface CampaignDetailDto extends CampaignDto {
  recipients: CampaignRecipientDto[];
}

export interface CampaignStatsDto {
  campaigns: number;
  recipients: number;
  sent: number;
  clicks: number;
  conversions: number;
  clickRate: number;
  conversionRate: number;
}

export interface CampaignPageDto {
  items: CampaignDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface RecipientInput {
  name?: string;
  email?: string;
  phone?: string;
}

const base = "/api/private/campaigns";

export const campaignsApi = {
  list: (q: { page?: number; status?: CampaignStatus; channel?: CampaignChannel } = {}) => {
    const url = new URL(base, window.location.origin);
    if (q.page) url.searchParams.set("page", String(q.page));
    if (q.status) url.searchParams.set("status", q.status);
    if (q.channel) url.searchParams.set("channel", q.channel);
    return apiFetch<CampaignPageDto>(url.pathname + url.search).then((r) => r.data);
  },
  stats: () => apiFetch<CampaignStatsDto>(`${base}/stats`).then((r) => r.data),
  get: (id: string) => apiFetch<CampaignDetailDto>(`${base}/${id}`).then((r) => r.data),
  create: (body: {
    name: string;
    channel: CampaignChannel;
    subject?: string;
    message: string;
    locationId?: string;
    scheduledAt?: string;
    recipients?: RecipientInput[];
  }) => apiFetch<CampaignDetailDto>(base, { method: "POST", body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: string, body: Record<string, unknown>) =>
    apiFetch<CampaignDetailDto>(`${base}/${id}`, { method: "PATCH", body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: string) => apiFetch<{ deleted: true }>(`${base}/${id}`, { method: "DELETE" }).then((r) => r.data),
  addRecipients: (id: string, recipients: RecipientInput[]) =>
    apiFetch<CampaignDetailDto>(`${base}/${id}/recipients`, { method: "POST", body: JSON.stringify({ recipients }) }).then((r) => r.data),
  send: (id: string) =>
    apiFetch<CampaignDetailDto & { sent: number; failed: number }>(`${base}/${id}/send`, { method: "POST" }).then((r) => r.data),
  qr: (id: string) => apiFetch<{ url: string; dataUrl: string }>(`${base}/${id}/qr`).then((r) => r.data),
};
