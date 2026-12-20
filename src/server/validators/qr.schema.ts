/**
 * Zod schemas for the QR Code module.
 */

import { QrStatus, QrType } from "@prisma/client";
import { z } from "zod";

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex code like #0f172a");

/**
 * Which business a GOOGLE_REVIEW QR points at.
 *
 *   LOCATION — one of the tenant's own Locations (requires `locationId`).
 *   CUSTOM   — any business, identified only by its pasted Google review
 *              link. Nothing needs to be connected or onboarded first.
 */
export const reviewTargetKinds = ["LOCATION", "CUSTOM"] as const;
export type ReviewTargetKind = (typeof reviewTargetKinds)[number];

/** Fields describing a CUSTOM (unconnected) Google review target. */
const customTargetFields = {
  customReviewLink: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => (v ? v : undefined)),
  customBusinessName: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined)),
  customCategory: z
    .string()
    .trim()
    .max(150)
    .optional()
    .transform((v) => (v ? v : undefined)),
  customCity: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : undefined)),
};

export const createQrSchema = z
  .object({
    type: z.nativeEnum(QrType).default(QrType.CUSTOM),
    label: z.string().trim().min(1, "Label is required").max(150),
    locationId: z.string().cuid().optional(),

    // GOOGLE_REVIEW only — where the review target comes from.
    reviewTarget: z.enum(reviewTargetKinds).default("LOCATION"),
    ...customTargetFields,

    // For CUSTOM / WEBSITE / SOCIAL_MEDIA / MENU: the destination URL.
    targetUrl: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .transform((v) => (v ? v : undefined)),

    // For WHATSAPP: build a wa.me link from these.
    whatsappNumber: z
      .string()
      .trim()
      .max(20)
      .optional()
      .transform((v) => (v ? v.replace(/[^\d]/g, "") : undefined)),
    whatsappMessage: z.string().trim().max(500).optional(),

    darkColor: hexColor.optional(),
    lightColor: hexColor.optional(),
  })
  .refine(
    (v) =>
      v.type === QrType.GOOGLE_REVIEW ||
      v.type === QrType.WHATSAPP ||
      Boolean(v.targetUrl),
    { message: "A target URL is required for this QR type", path: ["targetUrl"] },
  )
  .refine((v) => v.type !== QrType.WHATSAPP || Boolean(v.whatsappNumber), {
    message: "A WhatsApp number is required",
    path: ["whatsappNumber"],
  })
  .refine(
    (v) =>
      v.type !== QrType.GOOGLE_REVIEW ||
      v.reviewTarget !== "LOCATION" ||
      Boolean(v.locationId),
    { message: "Select a location for a Google review QR", path: ["locationId"] },
  )
  .refine(
    (v) =>
      v.type !== QrType.GOOGLE_REVIEW ||
      v.reviewTarget !== "CUSTOM" ||
      Boolean(v.customReviewLink),
    {
      message: "Paste the business's Google review or Maps link",
      path: ["customReviewLink"],
    },
  )
  .refine(
    (v) =>
      v.type !== QrType.GOOGLE_REVIEW ||
      v.reviewTarget !== "CUSTOM" ||
      Boolean(v.customBusinessName),
    {
      // The AI funnel writes reviews *about* this business, so a name is
      // not optional — a generic review is worse than no review.
      message: "Enter the business name",
      path: ["customBusinessName"],
    },
  );
export type CreateQrInput = z.infer<typeof createQrSchema>;

export const updateQrSchema = z.object({
  label: z.string().trim().min(1).max(150).optional(),
  targetUrl: z.string().trim().max(2000).optional(),
  status: z.nativeEnum(QrStatus).optional(),
  darkColor: hexColor.optional(),
  lightColor: hexColor.optional(),
  locationId: z.string().cuid().nullable().optional(),

  // Re-point or correct a custom Google review target without reprinting.
  ...customTargetFields,
});
export type UpdateQrInput = z.infer<typeof updateQrSchema>;

export const listQrQuerySchema = z.object({
  type: z.nativeEnum(QrType).optional(),
  status: z.nativeEnum(QrStatus).optional(),
  locationId: z.string().cuid().optional(),
});
export type ListQrQuery = z.infer<typeof listQrQuerySchema>;
