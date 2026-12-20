/**
 * GET  /api/private/ai/content — paged content library
 * POST /api/private/ai/content — generate a new piece of content
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { aiContentService } from "@/server/services/ai/aiContent.service";
import { contentGenerateSchema } from "@/server/validators/content.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:insights:read");
    const url = new URL(req.url);
    return ok(await aiContentService.list(ctx, url.searchParams));
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:content:generate");
    const body = await req.json().catch(() => null);
    const input = contentGenerateSchema.parse(body);
    const draft = await aiContentService.generate(ctx, input);
    return ok(draft, { message: "Content generated" });
  } catch (err) {
    return handleError(err);
  }
}
