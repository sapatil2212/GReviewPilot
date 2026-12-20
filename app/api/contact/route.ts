/**
 * POST /api/contact
 *
 * Public contact form on the marketing site. Unauthenticated by design.
 *
 * This exists because the form previously rendered a "Message received"
 * confirmation without sending anything, so every enquiry was discarded while
 * the sender was told a human would be in touch. The confirmation is now only
 * shown when delivery actually succeeded.
 *
 * Defences, in order: per-IP rate limit, honeypot, then strict Zod caps before
 * any mail work happens.
 */

import type { NextRequest } from "next/server";
import { callerKey, checkRateLimit } from "@/server/middleware/rateLimit";
import { emailService } from "@/server/email/email.service";
import { contactEnquirySchema } from "@/server/validators/contact.schema";
import { env } from "@/server/utils/env";
import { handleError, ok, fail } from "@/server/utils/response";
import { logger } from "@/server/utils/logger";

export const runtime = "nodejs";

const TOPIC_LABELS: Record<string, string> = {
  sales: "Sales / demo",
  support: "Support",
  partnership: "Partnership",
  other: "Other",
};

export async function POST(req: NextRequest) {
  try {
    // Five per hour per IP. A person sending a second enquiry after a typo is
    // fine; a script is not.
    checkRateLimit({
      key: `contact:${callerKey(req)}`,
      max: 5,
      windowMs: 60 * 60 * 1000,
    });

    const body = await req.json().catch(() => null);
    const input = contactEnquirySchema.parse(body);

    // Report success so the bot does not learn it was caught and retry with the
    // field omitted. Nothing is sent.
    if (input.__hp) return ok({ received: true });

    const to = env.SUPPORT_EMAIL || env.EMAIL_FROM;
    if (!to) {
      logger.error("Contact form has nowhere to deliver", {
        hint: "Set SUPPORT_EMAIL or EMAIL_FROM.",
      });
      return fail(
        "SERVICE_UNAVAILABLE",
        "Our contact form is temporarily unavailable. Please email us directly.",
        { status: 503 },
      );
    }

    await emailService.sendContactEnquiryEmail({
      to,
      topic: TOPIC_LABELS[input.topic] ?? input.topic,
      name: input.name,
      email: input.email,
      ...(input.company ? { company: input.company } : {}),
      ...(input.locations ? { locations: input.locations } : {}),
      message: input.message,
    });

    return ok({ received: true });
  } catch (err) {
    return handleError(err);
  }
}
