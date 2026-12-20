/**
 * Tenant-wide lead management validators.
 */

import { SiteFormSubmissionStatus } from "@prisma/client";
import { z } from "zod";

export const leadFilterSchema = z.object({
  status: z.nativeEnum(SiteFormSubmissionStatus).optional(),
  assignedToId: z.string().max(40).optional(),
  unassigned: z.coerce.boolean().optional(),
  formId: z.string().max(40).optional(),
  source: z.string().max(120).optional(),
  followUpDue: z.coerce.boolean().optional(),
  includeSpam: z.coerce.boolean().optional(),
});

export const updateLeadSchema = z
  .object({
    status: z.nativeEnum(SiteFormSubmissionStatus).optional(),
    // null clears the assignment; a string assigns to that user.
    assignedToId: z.string().max(40).nullable().optional(),
    // ISO datetime, or null to clear the reminder.
    followUpAt: z.string().datetime().nullable().optional(),
    source: z.string().trim().max(120).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;

export const addLeadNoteSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type AddLeadNoteInput = z.infer<typeof addLeadNoteSchema>;
