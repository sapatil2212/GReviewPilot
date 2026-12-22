/**
 * Public Business Growth Plan enrolment. Unauthenticated, so every field is capped.
 */

import { z } from "zod";

export const businessGrowthEnrolSchema = z.object({
  name: z.string().trim().min(1, "Please tell us your name").max(120),
  email: z.string().trim().email("Enter a valid email address").max(200),
  phone: z.string().trim().min(8, "Enter a phone number").max(30),
  businessName: z.string().trim().min(1, "Business name is required").max(160),
  city: z.string().trim().min(1, "City is required").max(80),
  locations: z.enum(["1 location", "2–5 locations", "6–20 locations", "20+ locations"], {
    errorMap: () => ({ message: "Select how many locations you manage" }),
  }),
  website: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined)),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "Please accept the terms to enrol" }),
  }),
  /** Honeypot. Any value means a bot filled a hidden field. */
  __hp: z.string().max(200).optional(),
});

export type BusinessGrowthEnrolInput = z.infer<typeof businessGrowthEnrolSchema>;
