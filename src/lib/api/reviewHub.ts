/**
 * Client for the Review Hub dashboard API (/api/private/review-hub/**).
 */
import { apiFetch } from "@/lib/fetcher";
import type { SocialLink } from "@/lib/review-hub/social-platforms";
import type { GoogleUrlResult } from "@/lib/review-hub/google-url";

const BASE = "/api/private/review-hub";

export interface RvBusinessDto {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  address: string | null;
  website: string | null;
  phone: string | null;
  logoUrl: string | null;
  services: string[];
  defaultLanguage: string;
  googleReviewUrl: string | null;
  socialLinks: SocialLink[];
  status: string;
  publicToken: string;
  /** Absolute /rv/<publicToken> URL (list endpoint only). */
  reviewUrl?: string;
  createdAt: string;
}

export interface RvBusinessInput {
  name: string;
  category?: string | null;
  description?: string | null;
  address?: string | null;
  website?: string | null;
  phone?: string | null;
  logoUrl?: string | null;
  services?: string[];
  defaultLanguage?: string;
  googleReviewUrl?: string | null;
  socialLinks?: SocialLink[];
  status?: "active" | "inactive";
}

export interface RvAllInOneDto {
  id: string;
  label: string;
  token: string;
  url: string;
  showBooking: boolean;
  showReview: boolean;
  showSocial: boolean;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
  scans: number;
  lastScanAt: string | null;
  createdAt: string;
  business: { id: string; name: string; active: boolean };
  socialCount: number;
  missing: Array<"booking" | "review" | "social">;
}

export interface RvAllInOneInput {
  businessId: string;
  label: string;
  showBooking: boolean;
  showReview: boolean;
  showSocial: boolean;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
}

export interface RvReviewQrDto {
  id: string;
  label: string;
  token: string;
  url: string;
  placement: string | null;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
  status: string;
  scans: number;
  opens: number;
  createdAt: string;
  business: { id: string; name: string; active: boolean; hasGoogleLink: boolean };
}

export interface RvReviewQrInput {
  businessId: string;
  label: string;
  placement?: string | null;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const reviewHubApi = {
  businesses: {
    list: async () => (await apiFetch<RvBusinessDto[]>(`${BASE}/businesses`)).data,
    create: async (input: RvBusinessInput) =>
      (await apiFetch<RvBusinessDto>(`${BASE}/businesses`, { method: "POST", ...json(input) })).data,
    update: async (id: string, input: Partial<RvBusinessInput>) =>
      (await apiFetch<RvBusinessDto>(`${BASE}/businesses/${id}`, { method: "PATCH", ...json(input) })).data,
    remove: async (id: string) => {
      await apiFetch(`${BASE}/businesses/${id}`, { method: "DELETE" });
    },
    link: async (id: string) =>
      (await apiFetch<{ url: string; hasGoogleLink: boolean }>(`${BASE}/businesses/${id}/link`)).data,
    validateUrl: async (url: string) =>
      (await apiFetch<GoogleUrlResult>(`${BASE}/businesses/validate-url`, { method: "POST", ...json({ url }) })).data,
    fromSetup: async () =>
      (
        await apiFetch<{
          name: string;
          category: string | null;
          website: string | null;
          phone: string | null;
          socialLinks: SocialLink[];
        }>(`${BASE}/businesses/from-setup`)
      ).data,
  },
  allInOne: {
    list: async () => (await apiFetch<RvAllInOneDto[]>(`${BASE}/all-in-one`)).data,
    options: async () =>
      (await apiFetch<{ booking: { name: string; url: string } | null }>(`${BASE}/all-in-one/options`)).data,
    create: async (input: RvAllInOneInput) =>
      (await apiFetch<{ id: string; token: string; url: string }>(`${BASE}/all-in-one`, { method: "POST", ...json(input) })).data,
    remove: async (id: string) => {
      await apiFetch(`${BASE}/all-in-one/${id}`, { method: "DELETE" });
    },
    imageUrl: (id: string, format: "png" | "svg", download = false) =>
      `${BASE}/all-in-one/${id}/image?format=${format}${download ? "&download=1" : ""}`,
  },
  reviewQr: {
    list: async () => (await apiFetch<RvReviewQrDto[]>(`${BASE}/qr`)).data,
    create: async (input: RvReviewQrInput) =>
      (await apiFetch<{ id: string; token: string; url: string }>(`${BASE}/qr`, { method: "POST", ...json(input) })).data,
    update: async (id: string, input: Partial<{ label: string; placement: string | null; status: "active" | "inactive" }>) => {
      await apiFetch(`${BASE}/qr/${id}`, { method: "PATCH", ...json(input) });
    },
    remove: async (id: string) => {
      await apiFetch(`${BASE}/qr/${id}`, { method: "DELETE" });
    },
    imageUrl: (id: string, format: "png" | "svg", download = false) =>
      `${BASE}/qr/${id}/image?format=${format}${download ? "&download=1" : ""}`,
  },
};