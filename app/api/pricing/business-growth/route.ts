/**
 * POST /api/pricing/business-growth
 *
 * Public enrolment for the Business Growth Plan. Sends one email to the
 * admin inbox and a copy to the person who submitted the form. Does not
 * create a workspace or change a plan.
 */

import type { NextRequest } from "next/server";
import { callerKey, checkRateLimit } from "@/server/middleware/rateLimit";
import { emailService } from "@/server/email/email.service";
import { businessGrowthEnrolSchema } from "@/server/validators/businessGrowth.schema";
import { env } from "@/server/utils/env";
import { handleError, ok, fail } from "@/server/utils/response";
import { logger } from "@/server/utils/logger";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    checkRateLimit({
      key: `business-growth:${callerKey(req)}`,
      max: 5,
      windowMs: 60 * 60 * 1000,
    });

    const body = await req.json().catch(() => null);
    const input = businessGrowthEnrolSchema.parse(body);
    if (input.__hp) return ok({ received: true });

    const adminTo = env.SUPPORT_EMAIL || env.EMAIL_FROM;
    if (!adminTo) {
      logger.error("Business Growth enrolment has nowhere to deliver", {
        hint: "Set SUPPORT_EMAIL or EMAIL_FROM.",
      });
      return fail(
        "SERVICE_UNAVAILABLE",
        "Enrolment is temporarily unavailable. Please email us directly.",
        { status: 503 },
      );
    }

    await emailService.sendBusinessGrowthEnrolment({
      adminTo,
      name: input.name,
      email: input.email,
      phone: input.phone,
      businessName: input.businessName,
      city: input.city,
      locations: input.locations,
      ...(input.website ? { website: input.website } : {}),
    });

    return ok({ received: true });
  } catch (err) {
    return handleError(err);
  }
}
