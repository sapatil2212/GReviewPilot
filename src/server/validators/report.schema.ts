/**
 * Report validators.
 */

import { ReportKind } from "@prisma/client";
import { z } from "zod";

export const generateReportSchema = z.object({
  kind: z.nativeEnum(ReportKind),
  periodDays: z.coerce.number().int().min(1).max(730).optional().default(30),
  locationId: z.string().cuid().optional(),
});
export type GenerateReportInput = z.infer<typeof generateReportSchema>;
