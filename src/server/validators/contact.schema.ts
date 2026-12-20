/**
 * Public contact-form payload.
 *
 * Caps are deliberately tight: this endpoint is unauthenticated, so every field
 * is a place someone can push volume. Validation runs before any mail work.
 */

import { z } from "zod";

export const contactEnquirySchema = z.object({
  topic: z.enum(["sales", "support", "partnership", "other"]).default("sales"),
  name: z.string().trim().min(1, "Please tell us your name").max(120),
  email: z.string().trim().email("Enter a valid email address").max(200),
  company: z.string().trim().max(160).optional(),
  locations: z.string().trim().max(60).optional(),
  message: z
    .string()
    .trim()
    .min(10, "Please add a little more detail")
    .max(4000),
  /**
   * Honeypot. Real users never see this field, so any value means a bot filled
   * every input on the page.
   */
  __hp: z.string().max(200).optional(),
});

export type ContactEnquiryInput = z.infer<typeof contactEnquirySchema>;
