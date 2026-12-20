/**
 * Two-factor auth validators.
 */

import { z } from "zod";

export const twoFactorCodeSchema = z.object({
  code: z.string().trim().min(4).max(40),
});
export type TwoFactorCodeInput = z.infer<typeof twoFactorCodeSchema>;
