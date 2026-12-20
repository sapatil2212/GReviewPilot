/**
 * Automation hook (Phase 2).
 *
 * The Playwright pre-check worker is not part of Phase 1. `approve` calls this
 * seam so a later phase can add RvAutomationJob tables and enqueue a job here
 * without touching the public flow. Automation must never sign in, solve
 * CAPTCHAs, type the review or press Publish: the customer publishes.
 */
export interface AutomationEnqueueInput {
  tenantId: string;
  businessId: string;
  qrCodeId: string | null;
  approvalId: string;
}

export function automationEnabled(): boolean {
  return false;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function enqueueAutomationJob(_input: AutomationEnqueueInput): Promise<{ jobId: string } | null> {
  return null;
}