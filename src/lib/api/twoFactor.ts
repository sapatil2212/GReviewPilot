/**
 * Typed client for two-factor authentication management.
 */

import { apiFetch } from "@/lib/fetcher";

export interface TwoFactorStatus {
  enabled: boolean;
  verifiedAt: string | null;
}

export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
  qr: string;
}

const base = "/api/private/security/2fa";

export const twoFactorApi = {
  status: () => apiFetch<TwoFactorStatus>(base).then((r) => r.data),
  setup: () => apiFetch<TwoFactorSetup>(`${base}/setup`, { method: "POST" }).then((r) => r.data),
  confirm: (code: string) =>
    apiFetch<{ recoveryCodes: string[] }>(`${base}/confirm`, {
      method: "POST",
      body: JSON.stringify({ code }),
    }).then((r) => r.data),
  disable: (code: string) =>
    apiFetch<{ disabled: true }>(`${base}/disable`, {
      method: "POST",
      body: JSON.stringify({ code }),
    }).then((r) => r.data),
  regenerateRecoveryCodes: (code: string) =>
    apiFetch<{ recoveryCodes: string[] }>(`${base}/recovery-codes`, {
      method: "POST",
      body: JSON.stringify({ code }),
    }).then((r) => r.data),
};
