/**
 * GET  /api/private/reports — saved report history
 * POST /api/private/reports — generate a new report snapshot
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { reportService } from "@/server/services/report.service";
import { generateReportSchema } from "@/server/validators/report.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "report:read");
    const url = new URL(req.url);
    return ok(await reportService.list(ctx, url.searchParams));
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "report:generate");
    const body = await req.json().catch(() => null);
    const input = generateReportSchema.parse(body);
    const saved = await reportService.generate(ctx, input.kind, input.periodDays, input.locationId ?? null);
    return ok(
      {
        id: saved.id,
        kind: saved.kind,
        title: saved.title,
        payload: saved.payload,
        createdAt: saved.createdAt.toISOString(),
      },
      { message: "Report generated" },
    );
  } catch (err) {
    return handleError(err);
  }
}
