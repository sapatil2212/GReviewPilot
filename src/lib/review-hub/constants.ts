/**
 * Review Hub shared constants. Pure: safe for server and client.
 */

export const LANGUAGES = [
  { code: "en", label: "English", speechLocale: "en-IN" },
  { code: "hi", label: "हिन्दी", speechLocale: "hi-IN" },
  { code: "mr", label: "मराठी", speechLocale: "mr-IN" },
  { code: "hinglish", label: "Hinglish", speechLocale: "hi-IN" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [LanguageCode, ...LanguageCode[]];

export function isLanguageCode(v: unknown): v is LanguageCode {
  return typeof v === "string" && LANGUAGES.some((l) => l.code === v);
}

export function speechLocaleFor(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.speechLocale ?? "en-IN";
}

export const EVENT_TYPES = [
  "page_view",
  "rating_selected",
  "feedback_submitted",
  "ai_generated",
  "draft_approved",
  "review_copied",
  "google_opened",
  "customer_reported_done",
  "social_opened",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const AI_KINDS = ["generate", "translate", "shorten", "expand"] as const;
export type AiKind = (typeof AI_KINDS)[number];

export const PLACEMENTS = [
  { value: "reception", label: "Reception" },
  { value: "billing", label: "Billing counter" },
  { value: "thank_you", label: "Thank-you card" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "website", label: "Website" },
  { value: "invoice", label: "Invoice" },
  { value: "other", label: "Other" },
] as const;
export const PLACEMENT_VALUES = PLACEMENTS.map((p) => p.value) as [string, ...string[]];

/** Google's own limit is 4000; we keep reviews short and readable. */
export const MAX_REVIEW_CHARS = 1000;

/** Public tokens: 18 random bytes, base64url (24 chars). */
export const TOKEN_RE = /^[A-Za-z0-9_-]{16,40}$/;
export const VISITOR_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidToken(v: unknown): v is string {
  return typeof v === "string" && TOKEN_RE.test(v);
}

/** Public URL paths. Phase 1 uses /rv and /l because /review and /qr are taken. */
export const PUBLIC_REVIEW_PATH = "/rv";
export const PUBLIC_HUB_PATH = "/l";

/** Sections the all-in-one page can show. `booking` is reserved for later. */
export const HUB_SECTIONS = ["booking", "review", "social"] as const;
export type HubSection = (typeof HUB_SECTIONS)[number];
/** Flip once the app has a public booking page; see allInOne.service resolveBookingTarget. */
export const BOOKING_SUPPORTED = false;