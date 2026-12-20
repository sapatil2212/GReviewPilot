/**
 * Zod schemas for the Review Hub module (Rv*).
 */
import { z } from "zod";
import {
  AI_KINDS,
  EVENT_TYPES,
  HEX_COLOR_RE,
  LANGUAGE_CODES,
  MAX_REVIEW_CHARS,
  PLACEMENT_VALUES,
  VISITOR_ID_RE,
} from "@/lib/review-hub/constants";
import { SOCIAL_PLATFORMS } from "@/lib/review-hub/social-platforms";

const hex = z.string().regex(HEX_COLOR_RE, "Colour must be a hex code like #0f172a");
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const logoUrl = z
  .string()
  .max(600_000, "Logo is too large")
  .refine(
    (v) => /^https:\/\//i.test(v) || /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v),
    "Logo must be an https link or an uploaded image",
  )
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

export const socialLinksSchema = z
  .array(z.object({ platform: z.enum(SOCIAL_PLATFORMS), url: z.string().trim().max(500) }))
  .max(12);

export const businessBodySchema = z.object({
  name: z.string().trim().min(2, "Enter the business name").max(160),
  category: optText(120),
  description: optText(2000),
  address: optText(300),
  website: optText(500),
  phone: optText(40),
  logoUrl,
  services: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  defaultLanguage: z.enum(LANGUAGE_CODES).default("en"),
  googleReviewUrl: optText(2000),
  socialLinks: socialLinksSchema.optional().default([]),
  status: z.enum(["active", "inactive"]).default("active"),
});
export const businessPatchSchema = businessBodySchema.partial();
export type BusinessBody = z.infer<typeof businessBodySchema>;

export const validateUrlSchema = z.object({ url: z.string().max(2000) });

export const allInOneBodySchema = z
  .object({
    businessId: z.string().uuid(),
    label: z.string().trim().min(2, "Enter a name for this QR").max(160),
    showBooking: z.boolean().default(false),
    showReview: z.boolean().default(true),
    showSocial: z.boolean().default(true),
    fgColor: hex.default("#0f172a"),
    bgColor: hex.default("#ffffff"),
    includeLogo: z.boolean().default(false),
  })
  .refine((v) => v.showBooking || v.showReview || v.showSocial, {
    message: "Turn on at least one section",
    path: ["showReview"],
  });
export type AllInOneBody = z.infer<typeof allInOneBodySchema>;

export const reviewQrBodySchema = z.object({
  businessId: z.string().uuid(),
  campaignId: z.string().uuid().optional().nullable(),
  label: z.string().trim().min(2, "Enter a name for this QR").max(160),
  placement: z.enum(PLACEMENT_VALUES).optional().nullable(),
  fgColor: hex.default("#0f172a"),
  bgColor: hex.default("#ffffff"),
  includeLogo: z.boolean().default(false),
});
export type ReviewQrBody = z.infer<typeof reviewQrBodySchema>;
export const reviewQrPatchSchema = z.object({
  label: z.string().trim().min(2).max(160).optional(),
  placement: z.enum(PLACEMENT_VALUES).optional().nullable(),
  fgColor: hex.optional(),
  bgColor: hex.optional(),
  includeLogo: z.boolean().optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

// ---------- public ----------
const visitorId = z.string().regex(VISITOR_ID_RE);
const language = z.enum(LANGUAGE_CODES);
const rating = z.number().int().min(1).max(5);

const transformObj = (mode: "translate" | "shorten" | "expand") =>
  z.object({
    mode: z.literal(mode),
    visitorId,
    rating,
    language,
    text: z.string().trim().min(8).max(MAX_REVIEW_CHARS),
  });

export const feedbackSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("generate"),
    visitorId,
    rating,
    language,
    feedback: z.string().trim().max(1500).default(""),
  }),
  transformObj("translate"),
  transformObj("shorten"),
  transformObj("expand"),
]);
export type FeedbackBody = z.infer<typeof feedbackSchema>;
export const aiKindSchema = z.enum(AI_KINDS);

export const approveSchema = z.object({
  visitorId,
  rating,
  language,
  feedback: z.string().trim().max(1500).default(""),
  finalText: z.string().trim().min(8).max(MAX_REVIEW_CHARS),
  edited: z.boolean(),
  confirmed: z.literal(true, { errorMap: () => ({ message: "Please confirm this is your own review" }) }),
});

export const eventSchema = z.object({
  visitorId,
  eventType: z.enum(EVENT_TYPES),
  rating: rating.optional(),
  language: language.optional(),
  platform: z.enum(SOCIAL_PLATFORMS).optional(),
  jobId: z.string().uuid().optional(),
});