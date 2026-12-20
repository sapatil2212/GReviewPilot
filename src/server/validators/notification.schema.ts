/**
 * Notification validators.
 */

import { z } from "zod";

export const markReadSchema = z.object({
  /** Specific ids to mark read. Omit + all=true to mark the whole feed read. */
  ids: z.array(z.string().min(1).max(40)).max(200).optional(),
  all: z.boolean().optional().default(false),
});

export type MarkReadInput = z.infer<typeof markReadSchema>;
