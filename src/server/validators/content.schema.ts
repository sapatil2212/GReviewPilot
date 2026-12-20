/**
 * AI Content Studio validators.
 */

import { AiContentKind } from "@prisma/client";
import { z } from "zod";

export const contentGenerateSchema = z.object({
  kind: z.nativeEnum(AiContentKind),
  brief: z.string().trim().max(2000).optional(),
  tone: z.string().trim().max(120).optional(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
});
export type ContentGenerateInput = z.infer<typeof contentGenerateSchema>;

export const contentPatchSchema = z.object({
  pinned: z.boolean(),
});
export type ContentPatchInput = z.infer<typeof contentPatchSchema>;
