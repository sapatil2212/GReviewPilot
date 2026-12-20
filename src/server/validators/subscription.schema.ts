/**
 * Subscription validators.
 */

import { z } from "zod";

export const changePlanSchema = z.object({
  plan: z.enum(["STARTER", "GROWTH", "SCALE", "ENTERPRISE"]),
});
export type ChangePlanInput = z.infer<typeof changePlanSchema>;
