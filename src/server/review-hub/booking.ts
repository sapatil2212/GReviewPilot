/**
 * Booking target resolution for the all-in-one page.
 *
 * Phase 1: this app has no public booking page or appointment model, so the
 * booking section is unavailable. To enable it later, set BOOKING_SUPPORTED
 * (constants.ts) to true and return { name, url } here (for example
 * `/book/<slug>`). Nothing else in the module needs restructuring: the
 * column, the toggle, the `missing` warning and the public card already exist.
 */
import { BOOKING_SUPPORTED } from "@/lib/review-hub/constants";

export interface BookingTarget {
  name: string;
  /** Path or absolute https URL. */
  url: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function resolveBookingTarget(_tenantId: string): Promise<BookingTarget | null> {
  if (!BOOKING_SUPPORTED) return null;
  return null;
}