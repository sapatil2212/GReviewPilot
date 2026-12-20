/**
 * Validators for advanced AI insights + competitor tracking.
 */

import { z } from "zod";

export const insightGenerateSchema = z.object({
  periodDays: z.coerce.number().int().min(1).max(730).optional().default(90),
  locationId: z.string().cuid().optional(),
});
export type InsightGenerateInput = z.infer<typeof insightGenerateSchema>;

export const competitorCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  placeId: z.string().trim().max(300).optional(),
  city: z.string().trim().max(120).optional(),
  address: z.string().trim().max(500).optional(),
  website: z.string().trim().url().max(500).optional(),
  primaryType: z.string().trim().max(150).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  reviewCount: z.coerce.number().int().min(0).max(10_000_000).optional(),
  note: z.string().trim().max(1000).optional(),
});
export type CompetitorCreateInput = z.infer<typeof competitorCreateSchema>;
