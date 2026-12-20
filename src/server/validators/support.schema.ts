/**
 * Support ticket validators.
 */

import { SupportPriority, SupportTicketStatus } from "@prisma/client";
import { z } from "zod";

export const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(300),
  message: z.string().trim().min(1).max(5000),
  priority: z.nativeEnum(SupportPriority).optional(),
  category: z.string().trim().max(120).optional(),
});

export const replyTicketSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const ticketStatusSchema = z.object({
  status: z.nativeEnum(SupportTicketStatus),
});
