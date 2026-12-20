/**
 * Review campaign validators.
 */

import { CampaignChannel } from "@prisma/client";
import { z } from "zod";

const recipientSchema = z.object({
  name: z.string().trim().max(200).optional(),
  email: z.string().trim().email().max(320).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const createCampaignSchema = z.object({
  name: z.string().trim().min(1).max(200),
  channel: z.nativeEnum(CampaignChannel),
  subject: z.string().trim().max(300).optional(),
  message: z.string().trim().min(1).max(4000),
  locationId: z.string().cuid().optional(),
  scheduledAt: z.string().datetime().optional(),
  recipients: z.array(recipientSchema).max(2000).optional(),
});
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export const updateCampaignSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    subject: z.string().trim().max(300).optional(),
    message: z.string().trim().min(1).max(4000).optional(),
    locationId: z.string().cuid().optional(),
    scheduledAt: z.string().datetime().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export const addRecipientsSchema = z.object({
  recipients: z.array(recipientSchema).min(1).max(2000),
});
